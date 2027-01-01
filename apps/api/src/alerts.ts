// What the admins should know about. The collectors raise it, the bot sends it, each key once.
import type pg from 'pg';

export async function raise(pool: pg.Pool, key: string, message: string, parserVersion: number): Promise<void> {
  const { rowCount } = await pool.query(
    // A newer parser tells again: what it still cannot read is news, and the collector goes by its version.
    `insert into private.alert (key, message, parser_version) values ($1, $2, $3)
     on conflict (key) do update set message = excluded.message, parser_version = excluded.parser_version,
       created_at = now(), sent_at = null
     where alert.parser_version < excluded.parser_version`,
    [key, message, parserVersion],
  );
  // Also in the log, for a setup without the bot.
  if (rowCount) console.warn(`ALERT ${message}`);
}

/** Lets the same key be raised again. */
export async function clear(pool: pg.Pool, key: string): Promise<void> {
  await pool.query('delete from private.alert where key = $1', [key]);
}

export async function unsent(pool: pg.Pool): Promise<{ key: string; message: string }[]> {
  const { rows } = await pool.query('select key, message from private.alert where sent_at is null order by created_at');
  return rows;
}

export async function markSent(pool: pg.Pool, key: string): Promise<void> {
  await pool.query('update private.alert set sent_at = now() where key = $1', [key]);
}
