// Replays: what is left to download, what went wrong, and what a parsed one holds.
import type pg from 'pg';
import { PARSER_VERSION, type Replay } from '../../parser/index.ts';
import { insertMany, playerIds, regionId, transaction, unique, type Db } from './db.ts';

async function guildIds(db: Db, region: number, names: string[]): Promise<Map<string, string>> {
  await db.query('insert into private.guild (region_id, name) select $1, unnest($2::text[]) on conflict do nothing', [
    region,
    unique(names).sort(),
  ]);
  const { rows } = await db.query('select id, name from private.guild where region_id = $1 and name = any($2)', [
    region,
    unique(names),
  ]);
  return new Map(rows.map((r) => [r.name, r.id]));
}

/** A failed replay is taken again up to this many times, each after a pause. */
const RETRIES = 3;
const PAUSE = '30 minutes';

/**
 * Takes the newest replay that is due. The attempt is counted here and not when it fails, so that a
 * replay which kills the whole process is given up on too.
 */
export async function nextReplay(pool: pg.Pool, region: string): Promise<{ recordNo: string; url: string } | null> {
  await pool.query(
    `update private.match_fetch f set status = 'failed', error = coalesce(error, 'the collector stopped on it')
     from private.match m join private.region r on r.id = m.region_id
     where m.id = f.match_id and r.code = $1 and f.status = 'detailed' and f.attempts > $2 and f.retry_at <= now()`,
    [region, RETRIES],
  );
  const { rows } = await pool.query(
    `with next as (
       select f.match_id, m.record_no, m.download_url
       from private.match_fetch f
       join private.match m on m.id = f.match_id
       join private.region r on r.id = m.region_id
       where r.code = $1 and f.status = 'detailed' and m.download_url is not null and f.retry_at <= now()
       -- While the game writes a version the parser does not know, the oldest go first: the CDN deletes
       -- them first.
       order by case when exists (select from private.alert where key like 'version:%' and parser_version = $3)
           then m.record_no else -m.record_no end
       limit 1
       for update of f skip locked
     )
     update private.match_fetch f set attempts = attempts + 1, retry_at = now() + $2::interval
     from next where f.match_id = next.match_id
     returning next.record_no, next.download_url`,
    [region, PAUSE, PARSER_VERSION],
  );
  return rows.length ? { recordNo: rows[0].record_no, url: rows[0].download_url } : null;
}

async function updateFetch(
  pool: pg.Pool,
  region: string,
  recordNo: string,
  set: string,
  values: unknown[] = [],
): Promise<void> {
  await pool.query(
    `update private.match_fetch f set ${set}
     from private.match m join private.region r on r.id = m.region_id
     where m.id = f.match_id and r.code = $1 and m.record_no = $2`,
    [region, recordNo, ...values],
  );
}

export async function markExpired(pool: pg.Pool, region: string, recordNo: string): Promise<void> {
  await updateFetch(pool, region, recordNo, `status = 'expired'`);
}

/** Records why an attempt failed; after the last retry the match keeps only its API data. */
export async function markReplayError(
  pool: pg.Pool,
  region: string,
  recordNo: string,
  message: string,
  path: string | null = null,
): Promise<void> {
  await updateFetch(
    pool,
    region,
    recordNo,
    `error = $3, replay_path = coalesce($4, replay_path), retry_at = now() + $5::interval,
     status = case when attempts > $6 then 'failed' else status end`,
    [message, path, PAUSE, RETRIES],
  );
}

/** Back into the queue as if not tried, for a day: there was no room to keep the file. */
export async function postponeReplay(pool: pg.Pool, region: string, recordNo: string, message: string): Promise<void> {
  await updateFetch(pool, region, recordNo, `error = $3, attempts = 0, retry_at = now() + interval '1 day'`, [message]);
}

export async function setReplayPath(
  pool: pg.Pool,
  region: string,
  recordNo: string,
  path: string | null,
): Promise<void> {
  await updateFetch(pool, region, recordNo, 'replay_path = $3', [path]);
}

export async function saveReplay(
  pool: pg.Pool,
  region: string,
  recordNo: string,
  replay: Replay,
  file: { path: string | null; uploadedAt: Date | null },
): Promise<void> {
  await transaction(pool, async (db) => {
    const rid = await regionId(db, region);
    const won = (team: number) => replay.rounds.filter((r) => r.winnerTeam === team).length;
    const { rows } = await db.query(
      `update private.match set played_at = coalesce($3, played_at), duration_ms = $4, game_version = $5,
         score_team0 = $6, score_team1 = $7, arena_x = $8, arena_z = $9
       where region_id = $1 and record_no = $2 returning id`,
      [
        rid,
        recordNo,
        file.uploadedAt,
        replay.durationMs,
        replay.gameVersion,
        won(0),
        won(1),
        replay.arena?.x ?? null,
        replay.arena?.z ?? null,
      ],
    );
    const matchId: string = rows[0].id;

    // Parsing again replaces everything; deletes cascade to the kills.
    await db.query('delete from private.participation where match_id = $1', [matchId]);
    await db.query('delete from private.round where match_id = $1', [matchId]);

    const fetch = (
      await db.query('select source_player_id, api_response from private.match_fetch where match_id = $1', [matchId])
    ).rows[0];
    const ids = await playerIds(db, rid, replay.players);
    // Kills name players by nickname, which is unique within one match.
    const players = new Map(replay.players.map((p) => [p.nickname, ids.get(p.userNo)!]));
    const guilds = await guildIds(
      db,
      rid,
      replay.players.flatMap((p) => p.character?.guildName ?? []),
    );

    const characters = new Map<string, string>();
    for (const p of replay.players) {
      if (!p.character?.characterName) continue;
      const playerId = players.get(p.nickname)!;
      const character = await db.query(
        `insert into private.character (player_id, name) values ($1, $2)
         on conflict (player_id, name) do update set name = excluded.name returning id`,
        [playerId, p.character.characterName],
      );
      characters.set(playerId, character.rows[0].id);
    }

    await insertMany(
      db,
      'private.participation',
      replay.players.map((p) => {
        const playerId = players.get(p.nickname)!;
        return {
          match_id: matchId,
          player_id: playerId,
          team: p.team,
          class_id: p.classType,
          skill_branch: p.skillBranch,
          kills: p.kills,
          deaths: p.deaths,
          cc_applied: p.ccApplied,
          damage_done: p.damageDone,
          damage_taken: p.damageTaken,
          recovery: p.recovery,
          rating: p.rating,
          class_rank: p.classRank,
          character_id: characters.get(playerId) ?? null,
          guild_id: (p.character?.guildName && guilds.get(p.character.guildName)) || null,
        };
      }),
    );
    // The answer the match was found with tells the change of the player it was asked for.
    const change: number | null = fetch.api_response?._myVaryRankRating ?? null;
    if (change !== null) {
      await db.query(
        `insert into private.rating_change (match_id, player_id, change)
         select match_id, player_id, $3 from private.participation where match_id = $1 and player_id = $2
         on conflict (match_id, player_id) do update set change = excluded.change`,
        [matchId, fetch.source_player_id, change],
      );
    }
    await insertMany(
      db,
      'private.round',
      replay.rounds.map((r) => ({
        match_id: matchId,
        number: r.round,
        winner_team: r.winnerTeam,
        start_ms: r.startMs,
        end_ms: r.endMs,
      })),
    );
    // A log entry that names someone outside the roster is dropped, it must not block the match.
    const logged = replay.kills.filter((k) => players.has(k.killer) && players.has(k.victim));
    await insertMany(
      db,
      'private.kill',
      logged.map((k, seq) => ({
        match_id: matchId,
        seq,
        round_number: k.round,
        at_ms: k.atMs,
        killer_id: players.get(k.killer),
        victim_id: players.get(k.victim),
        code: k.code,
      })),
    );
    await db.query(
      `update private.match_fetch set status = 'parsed', attempts = 0, error = null,
         parser_version = $2, replay_path = $3, warnings = $4
       where match_id = $1`,
      [matchId, replay.parserVersion, file.path, replay.warnings],
    );
  });
}

export async function outdatedReplays(
  pool: pg.Pool,
  version: number,
): Promise<{ region: string; recordNo: string; path: string; dated: boolean }[]> {
  const { rows } = await pool.query(
    `select r.code, m.record_no, f.replay_path, m.played_at is not null as dated
     from private.match_fetch f
     join private.match m on m.id = f.match_id
     join private.region r on r.id = m.region_id
     where f.replay_path is not null and (f.parser_version is null or f.parser_version < $1 or f.status = 'failed')`,
    [version],
  );
  return rows.map((r) => ({ region: r.code, recordNo: r.record_no, path: r.replay_path, dated: r.dated }));
}
