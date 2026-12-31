// Runs the image: brings the database up to date, then keeps every service running. When one of them
// stops, the others are stopped too and the container exits, for Docker to start it again.
import { type ChildProcess, spawn, spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const API = join(import.meta.dirname, '..', 'apps', 'api');

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

const database = new URL(required('DATABASE_URL'));
const password = required('AUTHENTICATOR_PASSWORD');
required('BETTER_AUTH_SECRET');

// The database is run apart from this container and may still be starting.
for (
  let attempt = 1;
  spawnSync('node', ['src/db/migrate.ts'], { cwd: API, stdio: 'inherit' }).status !== 0;
  attempt++
) {
  if (attempt === 20) throw new Error('the database could not be migrated');
  await sleep(3000);
}

// PostgREST logs in as the role that may only read what the API shows.
database.username = 'authenticator';
database.password = encodeURIComponent(password);

const children: ChildProcess[] = [];
let stopping = false;

function stop(code: number): void {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill('SIGTERM');
  const running = children.filter((child) => child.exitCode === null && child.signalCode === null);
  void Promise.race([
    Promise.all(running.map((child) => new Promise((done) => child.once('exit', done)))),
    sleep(8000),
  ]).then(() => process.exit(code));
}

function start(name: string, command: string, args: string[], cwd: string, env: Record<string, string>): void {
  const child = spawn(command, args, { cwd, stdio: 'inherit', env: { ...process.env, ...env } });
  children.push(child);
  child.once('error', (error) => {
    console.error(`${name}: ${error.message}`);
    stop(1);
  });
  child.once('exit', (code, signal) => {
    if (stopping) return;
    console.error(`${name} stopped (${signal ?? code})`);
    stop(code || 1);
  });
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => stop(0));

start('postgrest', 'postgrest', [], API, {
  PGRST_DB_URI: database.href,
  PGRST_DB_SCHEMAS: 'api',
  PGRST_DB_ANON_ROLE: 'web_anon',
  PGRST_DB_MAX_ROWS: '1000',
  PGRST_SERVER_PORT: '3000',
});
start('auth', 'node', ['src/auth/main.ts'], API, { AUTH_PORT: '3001' });
start('web', 'node', ['apps/web/server.js'], '/web', {
  PORT: '5173',
  HOSTNAME: '0.0.0.0',
  API_INTERNAL_URL: 'http://127.0.0.1:3000',
  AUTH_INTERNAL_URL: 'http://127.0.0.1:3001',
  SITE_URL: process.env.FRONT_URL || 'http://localhost:5173',
});
// Off while only the site is being worked on: collecting downloads gigabytes.
if (process.env.COLLECTOR !== 'false') start('collector', 'node', ['src/collector/main.ts'], API, {});
