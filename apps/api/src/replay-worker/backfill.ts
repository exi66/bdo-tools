// Queues the matches parsed before tracks were made, or before a player reached the top. With `--again`, those
// that have a track and a saved file, for when what is read of the files changes.
import { loadConfig } from '../collector/config.ts';
import { Store } from '../collector/store/index.ts';
import { KNOWN_GAME_VERSION } from '../parser/index.ts';

const config = loadConfig();
const store = new Store(process.env.DATABASE_URL);
const added = process.argv.includes('--again')
  ? await store.enqueueSaved(KNOWN_GAME_VERSION)
  : await store.enqueueParsed(config.trackTop, config.trackKeepMonths, KNOWN_GAME_VERSION);
console.log(`queued ${added} matches`);
await store.pool.end();
