// Applies db/migrations in order and sets the password PostgREST logs in with.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { reportCrashes } from '../report.ts';

reportCrashes('migrate');
const dir = join(import.meta.dirname, '..', '..', 'db', 'migrations');
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query('select pg_advisory_lock(727001)');
  await client.query(
    'create table if not exists public.migrations (name text primary key, applied_at timestamptz not null default now())',
  );
  const applied = new Set((await client.query('select name from public.migrations')).rows.map((r) => r.name));
  for (const name of readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort()) {
    if (applied.has(name)) continue;
    await client.query('begin');
    await client.query(readFileSync(join(dir, name), 'utf8'));
    await client.query('insert into public.migrations (name) values ($1)', [name]);
    await client.query('commit');
    console.log(`applied ${name}`);
  }
  const password = process.env.AUTHENTICATOR_PASSWORD;
  if (password) await client.query(`alter role authenticator password ${client.escapeLiteral(password)}`);
} finally {
  await client.end();
}
