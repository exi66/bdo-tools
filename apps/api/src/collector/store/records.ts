// Match details: which to ask the game about next, and what it answered.
import type pg from 'pg';
import type { MatchRecord } from '../game.ts';
import { regionId, transaction } from './db.ts';

const LEASE = '10 minutes';

/**
 * Takes the next batch of matches that belong to one player, newest first. The batch is hidden from
 * other workers for `LEASE`, so a worker that dies gives it back by doing nothing.
 */
export async function claimBatch(
  pool: pg.Pool,
  region: string,
  limit: number,
): Promise<{ userNo: string; recordNos: string[] } | null> {
  const { rows } = await pool.query(
    `with head as (
       select f.source_player_id
       from private.match_fetch f
       join private.match m on m.id = f.match_id
       join private.region r on r.id = m.region_id
       where r.code = $1 and f.status = 'pending' and f.retry_at <= now()
       order by m.record_no desc limit 1
       for update of f skip locked
     ), batch as (
       select f.match_id, m.record_no
       from private.match_fetch f
       join private.match m on m.id = f.match_id
       join private.region r on r.id = m.region_id
       where r.code = $1 and f.status = 'pending' and f.retry_at <= now()
         and f.source_player_id = (select source_player_id from head)
       order by m.record_no desc limit $2
       for update of f skip locked
     )
     update private.match_fetch f set retry_at = now() + $3::interval
     from batch, private.player p
     where f.match_id = batch.match_id and p.id = f.source_player_id
     returning p.user_no, batch.record_no`,
    [region, limit, LEASE],
  );
  if (!rows.length) return null;
  const recordNos = rows.map((r) => String(r.record_no)).sort((a, b) => Number(b) - Number(a));
  return { userNo: rows[0].user_no, recordNos };
}

/** Puts a claimed batch back after a failed request. */
export async function releaseBatch(pool: pg.Pool, region: string, recordNos: string[]): Promise<void> {
  await pool.query(
    `update private.match_fetch f set retry_at = now()
     from private.match m join private.region r on r.id = m.region_id
     where m.id = f.match_id and r.code = $1 and m.record_no = any($2) and f.status = 'pending'`,
    [region, recordNos],
  );
}

/**
 * Keeps the answers and the replay links. Players are written from the replay, because the answer
 * names them without ids. `requested` records missing from `records` are retried, then given up on.
 */
export async function saveDetails(
  pool: pg.Pool,
  region: string,
  requested: string[],
  records: MatchRecord[],
): Promise<void> {
  await transaction(pool, async (db) => {
    const rid = await regionId(db, region);
    const found = new Set<string>();
    for (const record of records) {
      const recordNo = String(record._recordNo);
      if (!requested.includes(recordNo)) continue;
      found.add(recordNo);
      const { rows } = await db.query(
        `update private.match set download_url = $3, play_time_s = $4
         where region_id = $1 and record_no = $2 returning id`,
        [rid, recordNo, record._downloadUrl, record._playTime],
      );
      await db.query(
        `update private.match_fetch set status = 'detailed', attempts = 0, retry_at = now(), error = null, api_response = $2
         where match_id = $1`,
        [rows[0].id, JSON.stringify(record)],
      );
    }
    const missing = requested.filter((id) => !found.has(id));
    if (missing.length) {
      await db.query(
        `update private.match_fetch f set attempts = attempts + 1, retry_at = now() + interval '1 hour',
           status = case when attempts >= 2 then 'unavailable' else status end
         from private.match m
         where m.id = f.match_id and m.region_id = $1 and m.record_no = any($2)`,
        [rid, missing],
      );
    }
  });
}
