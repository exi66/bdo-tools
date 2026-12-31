// Everything shiel-bot keeps. The site writes it through the API, the bot reads it.
import type pg from 'pg';

export type Item = { id: number; lvl: number };
export type Settings = { notifyCoupons: boolean; notifyQueue: boolean; items: Item[] };

/** Most items one user can watch. */
const MAX_ITEMS = 500;

const isWithin = (value: unknown, max: number): value is number =>
  Number.isSafeInteger(value) && (value as number) >= 0 && (value as number) <= max;

/** A list of items from a request, without repeats, or null when it is not one. */
export function parseItems(input: unknown, max = MAX_ITEMS): Item[] | null {
  if (!Array.isArray(input) || input.length > max) return null;
  const items = new Map<string, Item>();
  for (const value of input as unknown[]) {
    const { id, lvl } = (value ?? {}) as Record<string, unknown>;
    if (!isWithin(id, 2 ** 31 - 1) || !isWithin(lvl, 100)) return null;
    items.set(`${id}-${lvl}`, { id, lvl });
  }
  return [...items.values()];
}

export async function register(pool: pg.Pool | pg.PoolClient, discordId: string): Promise<void> {
  await pool.query('insert into shiel.subscriber (discord_id) values ($1) on conflict do nothing', [discordId]);
}

export async function settings(pool: pg.Pool, discordId: string): Promise<Settings> {
  const [user, items] = await Promise.all([
    pool.query(
      `select notify_coupons as "notifyCoupons", notify_queue as "notifyQueue"
       from shiel.subscriber where discord_id = $1`,
      [discordId],
    ),
    pool.query('select item_id as id, level as lvl from shiel.item where discord_id = $1 order by 1, 2', [discordId]),
  ]);
  return { ...(user.rows[0] ?? { notifyCoupons: false, notifyQueue: false }), items: items.rows };
}

/** Changes what is given and leaves the rest. */
export async function save(pool: pg.Pool, discordId: string, patch: Partial<Settings>): Promise<void> {
  const db = await pool.connect();
  try {
    await db.query('begin');
    await register(db, discordId);
    await db.query(
      `update shiel.subscriber
       set notify_coupons = coalesce($2, notify_coupons), notify_queue = coalesce($3, notify_queue)
       where discord_id = $1`,
      [discordId, patch.notifyCoupons ?? null, patch.notifyQueue ?? null],
    );
    if (patch.items) {
      await db.query('delete from shiel.item where discord_id = $1', [discordId]);
      await db.query(
        `insert into shiel.item (discord_id, item_id, level)
         select $1, id, lvl from jsonb_to_recordset($2) as i(id int, lvl smallint)`,
        [discordId, JSON.stringify(patch.items)],
      );
    }
    await db.query('commit');
  } catch (error) {
    await db.query('rollback');
    throw error;
  } finally {
    db.release();
  }
}

const ids = async (pool: pg.Pool, sql: string, values: unknown[] = []): Promise<string[]> =>
  (await pool.query(sql, values)).rows.map((row) => row.discord_id as string);

export const everyone = (pool: pg.Pool) => ids(pool, 'select discord_id from shiel.subscriber');

export const couponSubscribers = (pool: pg.Pool) =>
  ids(pool, 'select discord_id from shiel.subscriber where notify_coupons');

/** Those who watch this item at this level and want to hear about the queue. */
export const itemSubscribers = (pool: pg.Pool, id: number, lvl: number) =>
  ids(
    pool,
    `select discord_id from shiel.item join shiel.subscriber using (discord_id)
     where item_id = $1 and level = $2 and notify_queue`,
    [id, lvl],
  );

export async function publish(pool: pg.Pool, name: 'coupons' | 'queue', data: unknown[]): Promise<void> {
  await pool.query(
    `insert into shiel.snapshot (name, data) values ($1, $2)
     on conflict (name) do update set data = excluded.data, updated_at = now()`,
    [name, JSON.stringify(data)],
  );
}

/** What was published last, by name; null for what the bot has not seen yet. */
export async function snapshots(pool: pg.Pool) {
  const { rows } = await pool.query('select name, data, updated_at as "updatedAt" from shiel.snapshot');
  const of = (name: string) => {
    const row = rows.find((r) => r.name === name);
    return row ? { updatedAt: row.updatedAt as Date, data: row.data as unknown[] } : null;
  };
  return { coupons: of('coupons'), queue: of('queue') };
}
