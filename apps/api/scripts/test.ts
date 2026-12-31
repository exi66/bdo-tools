// `pnpm test`: starts a throwaway Postgres in Docker, migrates it, runs the tests and removes it.
// With TEST_DATABASE_URL set, that database is used instead; it must be empty.
import { execFileSync, spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const root = join(import.meta.dirname, '..');
const docker = (...args: string[]) => execFileSync('docker', args, { encoding: 'utf8' }).trim();
const node = (args: string[], env: Record<string, string>) =>
  spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit', env: { ...process.env, ...env } }).status ?? 1;

let url = process.env.TEST_DATABASE_URL;
let container: string | undefined;
let status = 1;
try {
  if (!url) {
    container = docker('run', '-d', '--rm', '-e', 'POSTGRES_PASSWORD=test', '-p', '127.0.0.1::5432', 'postgres:18');
    // Over TCP: the server answers on its socket already while it is still being set up.
    for (let i = 0; spawnSync('docker', ['exec', container, 'pg_isready', '-h', '127.0.0.1']).status !== 0; i++) {
      if (i === 60) throw new Error('the test database did not start');
      await sleep(500);
    }
    url = `postgres://postgres:test@${docker('port', container, '5432/tcp').split('\n')[0]}/postgres`;
  }
  status =
    node(['src/db/migrate.ts'], { DATABASE_URL: url }) ||
    node(['--test', '--test-concurrency=1', 'test/**/*.test.ts'], { TEST_DATABASE_URL: url });
} finally {
  if (container) docker('rm', '-f', container);
}
process.exit(status);
