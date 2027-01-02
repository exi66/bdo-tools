import { decodeRecord } from './codec.ts';
import { readContainer } from './container.ts';
import { parseRoster, parseScores, parseStartInfo, parseTimeline, roundsFromScores, type Timeline } from './match.ts';
import type { Player, Replay } from './types.ts';

export type * from './types.ts';

/** Bump when the output changes so stored replays get parsed again. */
export const PARSER_VERSION = 5;
export const KNOWN_GAME_VERSION = 217;
// The arena's centre follows the roster of six: x, height, z.
const ARENA_AT = 1199;

/** Read on its own, to name a version of which nothing else can be parsed. */
export function gameVersionOf(repz: Buffer): number | null {
  try {
    const entry = readContainer(repz).get('version.rep');
    return entry ? decodeRecord(entry.read()).readUInt32LE(4) : null;
  } catch {
    return null;
  }
}

/** One player without a file and one file without a player belong to each other. */
export function nameFiles(roster: { id: number; nickname: string }[], names: string[], warnings: string[]): void {
  const files = names.flatMap((name) => /^(\d+)\.rep$/.exec(name)?.[1] ?? []).map(Number);
  const lost = roster.filter((p) => !files.includes(p.id));
  if (!lost.length) return;
  const spare = files.filter((id) => !roster.some((p) => p.id === id));
  if (lost.length === 1 && spare.length === 1) lost[0]!.id = spare[0]!;
  else warnings.push(`no player file of ${lost.map((p) => p.nickname).join(', ')}`);
}

export function parseReplay(repz: Buffer): Replay {
  const entries = readContainer(repz);
  const warnings: string[] = [];

  const record = (name: string): Buffer => {
    const entry = entries.get(`${name}.rep`);
    if (!entry) throw new Error(`${name}.rep is missing`);
    return decodeRecord(entry.read());
  };
  const attempt = <T>(what: string, fallback: T, run: () => T): T => {
    try {
      return run();
    } catch (error) {
      warnings.push(`${what}: ${(error as Error).message}`);
      return fallback;
    }
  };

  // Without the roster there is nothing to store, so this one is allowed to throw.
  const roster = parseRoster(record('instanceInfo'), (id) => entries.has(`${id}.rep`));
  if (!roster.length) throw new Error('instanceInfo: no players found');
  nameFiles(roster, [...entries.keys()], warnings);

  const gameVersion = attempt('version', null, () => record('version').readUInt32LE(4));
  if (gameVersion !== null && gameVersion !== KNOWN_GAME_VERSION) {
    warnings.push(`unknown replay version ${gameVersion}, fields may have moved`);
  }
  const durationMs = attempt('replayLength', null, () => {
    const value = record('replayLength').readUInt32LE(4);
    // Some replays hold garbage here, which would not fit the database column either.
    if (value >= 0x80000000) throw new Error(`impossible duration ${value}`);
    return value;
  });
  const starts = attempt('StartInfo', new Map(), () => parseStartInfo(record('StartInfo')));
  const scores = attempt('scoreinfo', [], () => parseScores(record('scoreinfo')));
  // The kill log and round times are extras: results and totals do not depend on them.
  const timeline = attempt<Timeline>('timeLineEvent', { times: new Map(), kills: [] }, () =>
    parseTimeline(record('timeLineEvent')),
  );
  const rounds = roundsFromScores(scores).map((r) => ({ ...r, ...timeline.times.get(r.round) }));

  const players: Player[] = roster.map((entry) => ({ ...entry, character: starts.get(entry.nickname) ?? null }));

  const arena = attempt('arena', null, () => {
    if (gameVersion !== KNOWN_GAME_VERSION || roster.length !== 6) return null;
    const info = record('instanceInfo');
    return { x: Math.round(info.readFloatLE(ARENA_AT)), z: Math.round(info.readFloatLE(ARENA_AT + 8)) };
  });

  const score = scores.at(-1) ?? null;
  const winnerTeam = !score || score[0] === score[1] ? null : score[0] > score[1] ? 0 : 1;

  return {
    parserVersion: PARSER_VERSION,
    gameVersion,
    durationMs,
    arena,
    score,
    winnerTeam,
    rounds,
    kills: timeline.kills,
    players,
    warnings,
  };
}
