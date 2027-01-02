// Runs a collection step and pauses it after failures. Pauses double with every failure in a row.
import { report } from '../report.ts';

const BACKOFF_MS = 5 * 60_000;
const MAX_BACKOFF_MS = 20 * 60_000;

/** The returned function says whether the step did any work. */
export function guard(source: string, step: () => Promise<boolean | void>): () => Promise<boolean> {
  let pausedUntil = 0;
  let failures = 0;
  return async () => {
    if (pausedUntil > Date.now()) return false;
    try {
      const busy = (await step()) === true;
      failures = 0;
      return busy;
    } catch (error) {
      const pause = Math.min(BACKOFF_MS * 2 ** failures++, MAX_BACKOFF_MS);
      pausedUntil = Date.now() + pause;
      await report(source, error, `paused for ${pause / 60_000} min`);
      return false;
    }
  };
}
