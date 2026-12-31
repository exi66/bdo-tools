// The official rank list: who is where, on which classes, and which matches it names.
import type pg from 'pg';
import type { RankRow } from '../game.ts';
import { type Db, playerIds, regionId, transaction } from './db.ts';

/** Closes what changed or dropped off the list, then opens what has no current row. */
async function saveRanks(db: Db, region: number, incoming: string, now: Date): Promise<void> {
  await db.query(
    `update private.rank k set valid_to = $3
     from private.player p
     where p.id = k.player_id and p.region_id = $1 and k.valid_to is null and not exists (
       select from jsonb_populate_recordset(null::private.rank, $2) n
       where (n.player_id, n.place, n.wins, n.draws, n.losses) = (k.player_id, k.place, k.wins, k.draws, k.losses))`,
    [region, incoming, now],
  );
  await db.query(
    `insert into private.rank (player_id, place, wins, draws, losses, valid_from)
     select n.player_id, n.place, n.wins, n.draws, n.losses, $2
     from jsonb_populate_recordset(null::private.rank, $1) n
     where not exists (select from private.rank k where k.valid_to is null and k.player_id = n.player_id)`,
    [incoming, now],
  );
}

/** The same for the classes of each player, whose match counts are updated in place. */
async function saveClasses(db: Db, region: number, incoming: string, now: Date): Promise<void> {
  await db.query(
    `update private.player_class c set valid_to = $3
     from private.player p
     where p.id = c.player_id and p.region_id = $1 and c.valid_to is null and not exists (
       select from jsonb_populate_recordset(null::private.player_class, $2) n
       where (n.player_id, n.class_id, n.skill_branch) = (c.player_id, c.class_id, c.skill_branch))`,
    [region, incoming, now],
  );
  await db.query(
    `insert into private.player_class (player_id, class_id, skill_branch, records, last_record, valid_from)
     select n.player_id, n.class_id, n.skill_branch, n.records, n.last_record, $2
     from jsonb_populate_recordset(null::private.player_class, $1) n
     where not exists (select from private.player_class c where c.valid_to is null
       and (c.player_id, c.class_id, c.skill_branch) = (n.player_id, n.class_id, n.skill_branch))`,
    [incoming, now],
  );
  await db.query(
    `update private.player_class c set records = n.records, last_record = n.last_record
     from jsonb_populate_recordset(null::private.player_class, $1) n
     where c.valid_to is null and (c.player_id, c.class_id, c.skill_branch) = (n.player_id, n.class_id, n.skill_branch)
       and (c.records, c.last_record) is distinct from (n.records, n.last_record)`,
    [incoming],
  );
}

export async function rankAgeMs(pool: pg.Pool, region: string): Promise<number> {
  const { rows } = await pool.query('select ranked_at from private.region where code = $1', [region]);
  return rows[0]?.ranked_at ? Date.now() - rows[0].ranked_at.getTime() : Infinity;
}

/**
 * Stores changed standings and queues the matches the list mentions, only the newest `limit` of them
 * unless it is 0. Returns how many are new.
 */
export async function saveRankList(pool: pg.Pool, region: string, list: RankRow[], limit = 0): Promise<number> {
  const now = new Date();
  return transaction(pool, async (db) => {
    const rid = await regionId(db, region);
    const ids = await playerIds(
      db,
      rid,
      list.map((r) => ({ userNo: r._userNo, nickname: r._userNickname })),
    );

    const recordNos = (r: RankRow) =>
      (r._recordList ?? '')
        .split(',')
        .map(Number)
        .filter((n) => n > 0);
    // The list has a row per class of a player: place and results are the same in all of them.
    const ranks = new Map(
      list.map((r) => [
        r._userNo,
        {
          player_id: ids.get(r._userNo)!,
          place: r._ranking,
          wins: r._winCount,
          draws: r._drawCount,
          losses: r._loseCount,
        },
      ]),
    );
    const classes = new Map(
      list.map((r) => [
        `${r._userNo}/${r._classType}/${r._skillBranchType}`,
        {
          player_id: ids.get(r._userNo)!,
          class_id: r._classType,
          skill_branch: r._skillBranchType,
          records: recordNos(r).length,
          last_record: Math.max(0, ...recordNos(r)),
        },
      ]),
    );
    await saveRanks(db, rid, JSON.stringify([...ranks.values()]), now);
    await saveClasses(db, rid, JSON.stringify([...classes.values()]), now);

    const matches = new Map<number, string>();
    for (const r of list) {
      for (const id of recordNos(r)) matches.set(id, ids.get(r._userNo)!);
    }
    const newest = [...matches.keys()].sort((a, b) => b - a).slice(0, limit || undefined);
    const added = await db.query(
      `with added as (
         insert into private.match (region_id, record_no) select $1, unnest($2::bigint[])
         on conflict do nothing returning id, record_no
       )
       insert into private.match_fetch (match_id, source_player_id)
       select added.id, source.player_id
       from added join unnest($2::bigint[], $3::bigint[]) as source(record_no, player_id) using (record_no)`,
      [rid, newest, newest.map((n) => matches.get(n))],
    );
    await db.query('update private.region set ranked_at = $2 where id = $1', [rid, now]);
    return added.rowCount ?? 0;
  });
}
