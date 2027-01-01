// Parses saved replays again after the parser has changed.
import { readFile, stat } from 'node:fs/promises';
import { problems } from '../parser/check.ts';
import { KNOWN_GAME_VERSION, PARSER_VERSION, parseReplay } from '../parser/index.ts';
import { loadConfig } from './config.ts';
import { ReplayFiles } from './files.ts';
import { Store } from './store/index.ts';

const config = loadConfig();
const store = new Store(process.env.DATABASE_URL);
const files = new ReplayFiles(config.replayDir, config.holdBytes);

for (const { region, recordNo, path, dated } of await store.outdatedReplays(PARSER_VERSION)) {
  try {
    const replay = parseReplay(await readFile(path));
    const wrong = problems(replay);
    if (wrong.length) throw new Error(wrong.join(', '));
    const known = replay.gameVersion === KNOWN_GAME_VERSION;
    const held = files.isHeld(path);
    const uploadedAt = dated ? null : (await stat(path)).mtime;
    await store.saveReplay(region, recordNo, replay, { path, uploadedAt });
    const wanted = known && (await store.wantsTrack(region, recordNo, config.trackTop, config.trackKeepMonths));
    let now: string | null = path;
    // A held file that is understood now gives its place back.
    if (known && held) {
      if (wanted || config.keepReplays) now = await files.release(region, recordNo, path);
      else {
        await files.remove(path);
        now = null;
      }
      await store.setReplayPath(region, recordNo, now);
      // There is room again, and running out of it is news again.
      await store.clearAlert('hold-full');
    }
    if (wanted && now) await store.enqueueTrack(region, recordNo, now);
    console.log(`${region} ${recordNo}: ok`);
  } catch (error) {
    await store.markReplayError(region, recordNo, (error as Error).message, path);
    console.log(`${region} ${recordNo}: ${(error as Error).message}`);
  }
}
await store.pool.end();
