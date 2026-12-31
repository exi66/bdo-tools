// What happens to a downloaded replay.
import { parseReplay } from '../parser/index.ts';
import type { Replay } from '../parser/index.ts';
import type { Store } from './store/index.ts';

type ReplayStore = Pick<Store, 'saveReplay' | 'markReplayError'>;

/**
 * A replay that could not be parsed or saved is tried again later. The file is downloaded anew each
 * time, so a broken download gets another chance, as does a lost database connection. If even the
 * failure cannot be recorded, this throws and the match is taken again after its pause.
 */
export async function processReplay(
  store: ReplayStore,
  region: string,
  recordNo: string,
  file: { data: Buffer; path: string | null; uploadedAt: Date | null },
  log: (message: string) => void,
  parse: (data: Buffer) => Replay = parseReplay,
): Promise<void> {
  let replay;
  try {
    replay = parse(file.data);
  } catch (error) {
    await store.markReplayError(region, recordNo, (error as Error).message, file.path);
    log(`replay ${recordNo} not parsed: ${(error as Error).message}`);
    return;
  }
  try {
    await store.saveReplay(region, recordNo, replay, { path: file.path, uploadedAt: file.uploadedAt });
    log(`replay ${recordNo}: ${replay.score?.join(':') ?? '?'}`);
  } catch (error) {
    log(`replay ${recordNo} not saved: ${(error as Error).message}`);
    await store.markReplayError(region, recordNo, (error as Error).message);
  }
}
