// What the store modules share.
import pg from 'pg';

type Row = Record<string, unknown>;
export type Db = pg.ClientBase;

export const unique = <T>(values: T[]): T[] => [...new Set(values)];

export async function insertMany(db: Db, table: string, rows: Row[]): Promise<void> {
  if (!rows.length) return;
  const columns = Object.keys(rows[0]!).join(', ');
  await db.query(
    `insert into ${table} (${columns}) select ${columns} from jsonb_populate_recordset(null::${table}, $1)`,
    [JSON.stringify(rows)],
  );
}

export async function regionId(db: Db, code: string): Promise<number> {
  const find = async () => (await db.query('select id from private.region where code = $1', [code])).rows[0]?.id;
  const id = await find();
  if (id) return id;
  // Not inserted every time: a skipped insert still uses up a value of the smallint identity.
  await db.query('insert into private.region (code) values ($1) on conflict do nothing', [code]);
  return find();
}

/** Player ids by account id. A rename updates the nickname of the same row, other rows are left alone. */
export async function playerIds(
  db: Db,
  region: number,
  players: { userNo: number; nickname: string }[],
): Promise<Map<number, string>> {
  const byUser = new Map(players.map((p) => [p.userNo, p.nickname]));
  const userNos = [...byUser.keys()].sort((a, b) => a - b);
  const { rows } = await db.query(
    `with input as (
       select * from unnest($2::bigint[], $3::text[]) as i(user_no, nickname)
     ), changed as (
       insert into private.player as p (region_id, user_no, nickname)
       select $1, user_no, nickname from input
       on conflict (region_id, user_no) do update set nickname = excluded.nickname
       where p.nickname <> excluded.nickname
       returning id, user_no
     )
     select id, user_no from changed
     union all
     select p.id, p.user_no from private.player p join input using (user_no)
     where p.region_id = $1 and p.user_no not in (select user_no from changed)`,
    [region, userNos, userNos.map((n) => byUser.get(n))],
  );
  return new Map(rows.map((r) => [Number(r.user_no), r.id]));
}

export async function transaction<T>(pool: pg.Pool, run: (db: pg.PoolClient) => Promise<T>): Promise<T> {
  const db = await pool.connect();
  try {
    await db.query('begin');
    const result = await run(db);
    await db.query('commit');
    return result;
  } catch (error) {
    await db.query('rollback');
    throw error;
  } finally {
    db.release();
  }
}
