// The heavy parsing of replays: which matches wait for it, what it gives and how long that is kept.
import type pg from 'pg';
import type { Track } from '../../parser/player.ts';
import { insertMany, transaction } from './db.ts';

/** The skills statistics are made of: 92 is Emergency Escape (V), which everyone has. */
export const SKILLS = [92];

/** A failed job is taken again up to this many times, each after a pause. */
const RETRIES = 3;

// A match with someone of the top of the current rank list, not older than tracks are kept.
const WANTED = `exists (
    select from private.participation p join private.rank k on k.player_id = p.player_id and k.valid_to is null
    where p.match_id = m.id and k.place <= $1
  )
  and coalesce(m.played_at, now()) > now() - make_interval(months => $2)
  and not exists (select from private.match_track t where t.match_id = m.id)`;

export async function wantsTrack(
  pool: pg.Pool,
  region: string,
  recordNo: string,
  top: number,
  months: number,
): Promise<boolean> {
  const { rows } = await pool.query(
    `select 1 from private.match m join private.region r on r.id = m.region_id
     where r.code = $3 and m.record_no = $4 and ${WANTED}`,
    [top, months, region, recordNo],
  );
  return rows.length > 0;
}

export async function enqueueTrack(pool: pg.Pool, region: string, recordNo: string, path: string): Promise<void> {
  await pool.query(
    `insert into private.replay_job (match_id, path)
     select m.id, $3 from private.match m join private.region r on r.id = m.region_id
     where r.code = $1 and m.record_no = $2
     -- A job that failed or expired starts anew: the file is here again, and the parser may be another one by now.
     on conflict (match_id) do update set path = excluded.path, status = 'pending', error = null,
       attempts = case when replay_job.status = 'pending' then replay_job.attempts else 0 end,
       retry_at = case when replay_job.status = 'pending' then replay_job.retry_at else now() end
     where replay_job.status <> 'done'`,
    [region, recordNo, path],
  );
}

/** Queues the matches parsed before, for the files still saved or still on the CDN. */
export async function enqueueParsed(pool: pg.Pool, top: number, months: number, version: number): Promise<number> {
  const { rowCount } = await pool.query(
    `insert into private.replay_job (match_id, path)
     select m.id, f.replay_path from private.match m join private.match_fetch f on f.match_id = m.id
     where f.status = 'parsed' and m.game_version = $3 and ${WANTED}
     on conflict do nothing`,
    [top, months, version],
  );
  return rowCount ?? 0;
}

export interface Job {
  matchId: string;
  region: string;
  recordNo: string;
  url: string | null;
  path: string | null;
  attempts: number;
}

/**
 * Gives up the jobs whose every attempt ended with nothing said, as when a file takes the worker down with it: they
 * would be taken again for ever.
 */
export async function abandonJobs(pool: pg.Pool): Promise<Pick<Job, 'matchId' | 'region' | 'recordNo' | 'path'>[]> {
  const { rows } = await pool.query(
    `update private.replay_job j set status = 'failed', updated_at = now(),
       error = coalesce(j.error, 'the worker did not survive it')
     from private.match m join private.region r on r.id = m.region_id
     where m.id = j.match_id and j.status = 'pending' and j.attempts > $1 and j.retry_at <= now()
     returning j.match_id, r.code, m.record_no, j.path`,
    [RETRIES],
  );
  return rows.map((r) => ({ matchId: r.match_id, region: r.code, recordNo: r.record_no, path: r.path }));
}

/** The newest match that is due, those asked for by hand first, hidden from the other workers for a while. */
export async function claimJob(pool: pg.Pool): Promise<Job | null> {
  const { rows } = await pool.query(
    `with next as (
       select j.match_id, r.code, m.record_no, m.download_url
       from private.replay_job j
       join private.match m on m.id = j.match_id
       join private.region r on r.id = m.region_id
       where j.status = 'pending' and j.retry_at <= now()
       order by j.manual desc, m.played_at desc nulls last limit 1
       for update of j skip locked
     )
     update private.replay_job j set attempts = attempts + 1, retry_at = now() + interval '10 minutes'
     from next where j.match_id = next.match_id
     returning next.match_id, next.code, next.record_no, next.download_url, j.path, j.attempts`,
  );
  const row = rows[0];
  return row
    ? {
        matchId: row.match_id,
        region: row.code,
        recordNo: row.record_no,
        url: row.download_url,
        path: row.path,
        attempts: row.attempts,
      }
    : null;
}

/** The arena comes along: a match parsed before it was read has none, and is not played back without one. */
export async function saveTrack(
  pool: pg.Pool,
  matchId: string,
  track: Track,
  arena: { x: number; z: number } | null = null,
): Promise<void> {
  await transaction(pool, async (db) => {
    if (arena) {
      await db.query('update private.match set arena_x = $2, arena_z = $3 where id = $1', [matchId, arena.x, arena.z]);
    }
    await db.query(
      `insert into private.match_track (match_id, data) values ($1, $2)
       on conflict (match_id) do update set data = excluded.data`,
      [matchId, JSON.stringify(track)],
    );
    const { rows } = await db.query(
      `select p.player_id, pl.user_no from private.participation p join private.player pl on pl.id = p.player_id
       where p.match_id = $1`,
      [matchId],
    );
    const ids = new Map(rows.map((r) => [Number(r.user_no), r.player_id]));
    await db.query('delete from private.skill_use where match_id = $1', [matchId]);
    await insertMany(
      db,
      'private.skill_use',
      track.players.flatMap((p) =>
        p.skills
          .filter(([, skill]) => SKILLS.includes(skill) && ids.has(p.userNo))
          .map(([at, skill]) => ({ match_id: matchId, player_id: ids.get(p.userNo), skill_id: skill, at_ms: at })),
      ),
    );
    await db.query(
      `update private.replay_job set status = 'done', error = null, path = null, updated_at = now()
       where match_id = $1`,
      [matchId],
    );
  });
}

export async function expireJob(pool: pg.Pool, matchId: string): Promise<void> {
  await pool.query(`update private.replay_job set status = 'expired', updated_at = now() where match_id = $1`, [
    matchId,
  ]);
}

/** Returns whether that was the last attempt. */
export async function failJob(pool: pg.Pool, matchId: string, message: string): Promise<boolean> {
  const { rows } = await pool.query(
    `update private.replay_job set error = $2, updated_at = now(), retry_at = now() + interval '30 minutes',
       status = case when attempts > $3 then 'failed' else status end
     where match_id = $1 returning status`,
    [matchId, message, RETRIES],
  );
  return rows[0]?.status === 'failed';
}

/** The file moved or is gone: neither the job nor a later reparse may look for it at the old place. */
export async function moveFile(pool: pg.Pool, matchId: string, path: string | null): Promise<void> {
  await pool.query('update private.replay_job set path = $2 where match_id = $1', [matchId, path]);
  await pool.query('update private.match_fetch set replay_path = $2 where match_id = $1', [matchId, path]);
}

export async function purgeTracks(pool: pg.Pool, months: number): Promise<number> {
  const old = `select id from private.match
    where coalesce(played_at, now()) < now() - make_interval(months => $1)`;
  await pool.query(`delete from private.skill_use where match_id in (${old})`, [months]);
  const { rowCount } = await pool.query(`delete from private.match_track where match_id in (${old})`, [months]);
  return rowCount ?? 0;
}

/** The saved files that stay: the favourites of users and those a worker still waits for. */
export async function keptFiles(pool: pg.Pool): Promise<Set<string>> {
  const { rows } = await pool.query(
    `select f.replay_path as path from private.match_fetch f
     where f.replay_path is not null and exists (select from auth.favorite_replay v where v.match_id = f.match_id)
     union select path from private.replay_job where status = 'pending' and path is not null`,
  );
  return new Set(rows.map((r) => r.path));
}

/**
 * The files that are not where they belong: favourites outside their folder (`prefix`), and those in it that nobody
 * keeps any more. One a worker waits for stays where it is until it is read.
 */
export async function misplacedFiles(pool: pg.Pool, prefix: string): Promise<{ matchId: string; path: string }[]> {
  const { rows } = await pool.query(
    `select f.match_id::text as "matchId", f.replay_path as path from private.match_fetch f
     where f.replay_path is not null
       and exists (select from auth.favorite_replay v where v.match_id = f.match_id) <> starts_with(f.replay_path, $1)
       and not exists (select from private.replay_job j where j.match_id = f.match_id and j.status = 'pending')`,
    [prefix],
  );
  return rows;
}

export async function forgetFiles(pool: pg.Pool, paths: string[]): Promise<void> {
  if (!paths.length) return;
  await pool.query('update private.match_fetch set replay_path = null where replay_path = any($1)', [paths]);
  await pool.query('update private.replay_job set path = null where path = any($1)', [paths]);
}

/** Reads again, from the saved files, the tracks already made: for when what is read of them changes. */
export async function enqueueSaved(pool: pg.Pool, gameVersion: number): Promise<number> {
  const { rowCount } = await pool.query(
    `insert into private.replay_job (match_id, path)
     select f.match_id, f.replay_path from private.match_fetch f join private.match m on m.id = f.match_id
     where f.replay_path is not null and m.game_version = $1
       and exists (select from private.match_track t where t.match_id = m.id)
     on conflict (match_id) do update
     set path = excluded.path, status = 'pending', attempts = 0, retry_at = now(), error = null, updated_at = now()`,
    [gameVersion],
  );
  return rowCount ?? 0;
}
