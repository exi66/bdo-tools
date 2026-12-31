// Parses saved replays again after the parser has changed.
import { readFile } from 'node:fs/promises';
import { PARSER_VERSION, parseReplay } from '../parser/index.ts';
import { Store } from './store/index.ts';

const store = new Store(process.env.DATABASE_URL);
for (const { region, recordNo, path } of await store.outdatedReplays(PARSER_VERSION)) {
  try {
    const replay = parseReplay(await readFile(path));
    await store.saveReplay(region, recordNo, replay, { path, uploadedAt: null });
    console.log(`${region} ${recordNo}: ok`);
  } catch (error) {
    await store.markReplayError(region, recordNo, (error as Error).message, path);
    console.log(`${region} ${recordNo}: ${(error as Error).message}`);
  }
}
await store.pool.end();
