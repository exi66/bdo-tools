// What is thrown away with time, as logrotate does it for logs: one process, whatever collects the data. A new
// kind of it is one more entry of the list.
import { setTimeout as sleep } from 'node:timers/promises';
import { loadConfig } from '../collector/config.ts';
import { ReplayFiles } from '../collector/files.ts';
import { Store } from '../collector/store/index.ts';
import { report, reportCrashes } from '../report.ts';

const MINUTE = 60_000;

reportCrashes('rotation');

const config = loadConfig();
const store = new Store(process.env.DATABASE_URL);
const files = new ReplayFiles(config.replayDir, config.holdBytes);
const stop = new AbortController();

for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => stop.abort());

interface Rotation {
  name: string;
  everyMs: number;
  /** How many were removed. */
  run: () => Promise<number>;
}

const ROTATIONS: Rotation[] = [
  {
    // Saved replays: by age and by how much they take. The favourites of users are first taken to their own folder,
    // and those given up brought back.
    name: 'replay files',
    everyMs: MINUTE,
    run: async () => {
      // Removed first: a move that fails, as with a full disk, must not keep the room taken.
      const removed = await files.purge(config.replayKeepMs, config.replayKeepBytes, await store.keptFiles());
      await store.forgetFiles(removed);
      for (const { matchId, path } of await store.misplacedFiles(files.favorites)) {
        // The held ones have a folder and rules of their own, and are not removed as it is.
        if (files.isHeld(path)) continue;
        try {
          const moved = await files.copyAcross(path);
          if (!moved) continue;
          // The old file goes only when the new one is spoken of, so that a download never misses.
          await store.moveFile(matchId, moved);
          await files.remove(path);
        } catch (error) {
          await report('rotation', error, `match ${matchId}`);
        }
      }
      return removed.length;
    },
  },
  {
    // Movement and skills of old matches, in the database.
    name: 'tracks',
    everyMs: 60 * MINUTE,
    run: () => store.purgeTracks(config.trackKeepMonths),
  },
];

async function rotate({ name, everyMs, run }: Rotation): Promise<void> {
  while (!stop.signal.aborted) {
    try {
      const removed = await run();
      if (removed) console.log(`${name}: removed ${removed}`);
    } catch (error) {
      await report(`rotation, ${name}`, error);
    }
    await sleep(everyMs, undefined, { signal: stop.signal }).catch(() => {});
  }
}

console.log(`rotating ${ROTATIONS.map((r) => r.name).join(', ')}`);
await Promise.all(ROTATIONS.map(rotate));
await store.pool.end();
