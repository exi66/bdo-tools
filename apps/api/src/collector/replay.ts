// What happens to a downloaded replay.
import { gameVersionOf, KNOWN_GAME_VERSION, PARSER_VERSION, parseReplay } from '../parser/index.ts';
import type { Replay } from '../parser/index.ts';
import { problems } from '../parser/check.ts';
import type { Store } from './store/index.ts';

type ReplayStore = Pick<Store, 'saveReplay' | 'markReplayError' | 'postponeReplay' | 'alert'>;

interface File {
  data: Buffer;
  path: string | null;
  uploadedAt: Date | null;
}

/** Keeps the file for a parser that understands it; null when there is no room. */
type Hold = () => Promise<string | null>;

/**
 * A replay that does not look right is not saved: it is kept on disk and the admins are told. One of a
 * new game version is also kept, even when it looks right. A replay that could not be parsed or saved is
 * tried again later. Returns what was saved and where the file is.
 */
export async function processReplay(
  store: ReplayStore,
  region: string,
  recordNo: string,
  file: File,
  log: (message: string) => void,
  hold: Hold,
  parse: (data: Buffer) => Replay = parseReplay,
): Promise<{ replay: Replay; path: string | null } | null> {
  let replay: Replay | null = null;
  let problem: string | null = null;
  try {
    replay = parse(file.data);
    problem = problems(replay).join(', ') || null;
  } catch (error) {
    problem = (error as Error).message;
  }

  const version = replay ? replay.gameVersion : gameVersionOf(file.data);
  const unknown = version !== null && version !== KNOWN_GAME_VERSION;
  let path = file.path;

  if (problem || unknown) {
    // Apart from the rest, which are removed after a while.
    path = await hold();
    const outcome = problem ? `разбор не прошёл: ${problem}` : 'разбор прошёл проверки';
    if (unknown) {
      await store.alert(
        `version:${version}`,
        `Новая версия реплея ${version} (${region}, матч ${recordNo}): ${outcome}.`,
        PARSER_VERSION,
      );
    } else {
      await store.alert(
        `broken:${PARSER_VERSION}`,
        `Реплей не разобрался (${region}, матч ${recordNo}): ${problem}.`,
        PARSER_VERSION,
      );
    }
    if (!path) {
      await store.alert(
        'hold-full',
        'Место для неразобранных реплеев (REPLAY_HOLD_GB) заполнено, новые не сохраняются.',
        PARSER_VERSION,
      );
    }
  }

  if (problem || !replay) {
    log(`replay ${recordNo} not parsed: ${problem}`);
    // Without a saved file the match stays in the queue, while the CDN still has it.
    if (path) await store.markReplayError(region, recordNo, problem!, path);
    else await store.postponeReplay(region, recordNo, problem!);
    return null;
  }

  try {
    await store.saveReplay(region, recordNo, replay, { path, uploadedAt: file.uploadedAt });
    log(`replay ${recordNo}: ${replay.score?.join(':') ?? '?'}`);
    return { replay, path };
  } catch (error) {
    log(`replay ${recordNo} not saved: ${(error as Error).message}`);
    await store.markReplayError(region, recordNo, (error as Error).message);
    return null;
  }
}
