// Whether a parsed replay looks like a real match. A new game version may move fields without
// breaking the parser, which would then return nonsense without an error.
import type { Replay } from './types.ts';

/** What is wrong with it, empty when nothing is. */
export function problems(replay: Replay): string[] {
  const found: string[] = [];
  const team = (n: number) => replay.players.filter((p) => p.team === n).length;
  if (replay.players.length !== 6 || team(0) !== 3 || team(1) !== 3) found.push('not three against three');

  const score = replay.score;
  if (!score || Math.max(...score) < 1 || Math.max(...score) > 3) found.push(`impossible score ${score?.join(':')}`);

  // The log agrees with the totals in every replay seen. Without a log there is nothing to compare.
  if (replay.kills.length) {
    const differs = replay.players.some(
      (p) =>
        replay.kills.filter((k) => k.victim === p.nickname).length !== p.deaths ||
        replay.kills.filter((k) => k.killer === p.nickname).length !== p.kills,
    );
    if (differs) found.push('the kill log does not match the totals');
  }
  return found;
}
