// Rating changes of rank list players, which the game tells only about the player asked.
import type pg from 'pg';
import type { MatchRecord } from '../game.ts';

/**
 * A rank list player with matches whose rating change they were not asked about, newest first.
 * Replays are parsed by then, so asking costs one request for up to `limit` matches.
 */
export async function nextRatingBatch(
  pool: pg.Pool,
  region: string,
  limit: number,
): Promise<{ userNo: string; recordNos: string[] } | null> {
  const { rows } = await pool.query(
    `with unasked as (
       select p.player_id, m.record_no
       from private.participation p
       join private.match m on m.id = p.match_id
       join private.region r on r.id = m.region_id
       where r.code = $1
         and exists (select from private.rank k where k.player_id = p.player_id and k.valid_to is null)
         and not exists (select from private.rating_change c where (c.match_id, c.player_id) = (p.match_id, p.player_id))
     )
     select pl.user_no, u.record_no
     from unasked u join private.player pl on pl.id = u.player_id
     where u.player_id = (select player_id from unasked order by record_no desc limit 1)
     order by u.record_no desc limit $2`,
    [region, limit],
  );
  return rows.length ? { userNo: rows[0].user_no, recordNos: rows.map((r) => r.record_no) } : null;
}

/** Every requested match is remembered, also without an answer, so that it is not asked again. */
export async function saveRatingChanges(
  pool: pg.Pool,
  region: string,
  userNo: string,
  requested: string[],
  records: MatchRecord[],
): Promise<void> {
  const changes = new Map(records.map((r) => [String(r._recordNo), r._myVaryRankRating ?? null]));
  await pool.query(
    `insert into private.rating_change (match_id, player_id, change)
     select m.id, pl.id, asked.change
     from unnest($3::bigint[], $4::int[]) as asked(record_no, change)
     join private.region r on r.code = $1
     join private.match m on m.region_id = r.id and m.record_no = asked.record_no
     join private.player pl on pl.region_id = r.id and pl.user_no = $2
     on conflict do nothing`,
    [region, userNo, requested, requested.map((n) => changes.get(n) ?? null)],
  );
}
