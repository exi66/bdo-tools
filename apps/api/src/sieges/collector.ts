// The collector of the sieges: who holds what, from the game's guild ranking. One loop per region.
import { setTimeout as sleep } from 'node:timers/promises';
import { loadConfig } from '../collector/config.ts';
import { GameApi } from '../collector/game.ts';
import { guard } from '../collector/guard.ts';
import { Store } from '../collector/store/index.ts';
import { reportCrashes } from '../report.ts';

const CHECK_MS = 30_000;

reportCrashes('collector-sieges');

const config = loadConfig();
const store = new Store(process.env.DATABASE_URL);
const stop = new AbortController();

for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => stop.abort());

async function run(region: string): Promise<void> {
  const log = (message: string) => console.log(`${region} ${message}`);
  const api = new GameApi(config.requestDelayMs);
  const guilds = guard(`${region} guild ranking`, async () => {
    if ((await store.guildAgeMs(region)) < config.guildIntervalMs) return;
    const list = await api.guildRankList(region);
    const holders = await store.saveGuilds(region, list);
    log(`guild ranking: ${list.length} guilds, ${holders} hold something`);
  });
  while (!stop.signal.aborted) {
    await guilds();
    await sleep(CHECK_MS, undefined, { signal: stop.signal }).catch(() => {});
  }
}

console.log(`watching the guild ranking of ${config.regions.join(', ')}`);
await Promise.all(config.regions.map(run));
await store.pool.end();
