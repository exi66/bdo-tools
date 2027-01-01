// Queues the matches parsed before tracks were made, or before a player reached the top.
import { loadConfig } from '../collector/config.ts';
import { Store } from '../collector/store/index.ts';
import { KNOWN_GAME_VERSION } from '../parser/index.ts';

const config = loadConfig();
const store = new Store(process.env.DATABASE_URL);
const added = await store.enqueueParsed(config.trackTop, config.trackKeepMonths, KNOWN_GAME_VERSION);
console.log(`queued ${added} matches`);
await store.pool.end();
