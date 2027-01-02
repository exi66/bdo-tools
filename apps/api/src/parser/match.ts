// Match-level records: instanceInfo, StartInfo, scoreinfo, timeLineEvent.
import { u64, wstr } from './binary.ts';
import type { Kill, Round, Team } from './types.ts';

const PLAYER_START = 6;
const PLAYER_SIZE = 192;
// Each team is followed by four floats (apparently its spawn point).
const TEAM_GAP = 16;
/** Three against three. What follows the last block may read like one. */
const ROSTER_SIZE = 6;

export interface RosterEntry {
  id: number;
  /** The game's account id, the same as `_userNo` in the rank list. */
  userNo: number;
  nickname: string;
  team: Team;
  classType: number;
  skillBranch: number;
  rating: number | null;
  classRank: number | null;
  kills: number;
  deaths: number;
  ccApplied: number;
  damageDone: number;
  damageTaken: number;
  recovery: number;
  /** Fields whose meaning is not established yet. */
  unknown: { rank2: number; score2: number };
}

const NAME = /^[\p{L}\p{N}_]+$/u;

/**
 * `hasPlayerFile` tells a real player block apart from whatever follows the roster. A block without one is taken
 * too if it reads like a player: the id of one who came back to the match may not be the one their file is named by.
 */
export function parseRoster(buf: Buffer, hasPlayerFile: (id: number) => boolean): RosterEntry[] {
  const roster: RosterEntry[] = [];
  const isPlayer = (at: number) => {
    if (at + PLAYER_SIZE > buf.length || !NAME.test(wstr(buf, at))) return false;
    if (hasPlayerFile(u64(buf, at + 78))) return true;
    const small = (value: number) => value > 0 && value < 2 ** 32;
    return small(u64(buf, at + 62)) && small(u64(buf, at + 78)) && buf.readUInt8(at + 180) <= 1;
  };
  let at = PLAYER_START;
  while (roster.length < ROSTER_SIZE && (isPlayer(at) || isPlayer((at += TEAM_GAP)))) {
    const id = u64(buf, at + 78);
    const nickname = wstr(buf, at);
    const classRank = buf.readInt32LE(at + 86);
    const rating = buf.readUInt32LE(at + 90);
    roster.push({
      id,
      userNo: u64(buf, at + 62),
      nickname,
      team: buf.readUInt8(at + 180) as Team,
      classType: buf.readUInt8(at + 174),
      skillBranch: buf.readUInt8(at + 179),
      rating: rating || null,
      classRank: classRank > 0 ? classRank : null,
      kills: buf.readUInt32LE(at + 142),
      deaths: buf.readUInt32LE(at + 146),
      ccApplied: buf.readUInt32LE(at + 118),
      damageDone: buf.readUInt32LE(at + 154),
      damageTaken: buf.readUInt32LE(at + 150),
      recovery: buf.readUInt32LE(at + 114),
      unknown: { rank2: buf.readInt32LE(at + 94), score2: buf.readUInt32LE(at + 98) },
    });
    at += PLAYER_SIZE;
  }
  return roster;
}

const START_AT = 12;
const START_SIZE = 1136;

export interface Character {
  characterName: string;
  guildName: string | null;
}

/** Keyed by family name. */
export function parseStartInfo(buf: Buffer): Map<string, Character> {
  const players = new Map<string, Character>();
  for (let at = START_AT; at + 1106 <= buf.length; at += START_SIZE) {
    const family = wstr(buf, at + 62);
    if (family) players.set(family, { characterName: wstr(buf, at), guildName: wstr(buf, at + 1044) || null });
  }
  return players;
}

/** Cumulative score after every round, in round order. */
export function parseScores(buf: Buffer): [number, number][] {
  const count = buf.readUInt32LE(4);
  const scores: [number, number][] = [];
  // Entry 0 is the initial 0:0.
  for (let i = 1; i < count; i++) {
    const at = 8 + i * 16;
    scores.push([buf.readUInt8(at + 8), buf.readUInt8(at + 9)]);
  }
  return scores;
}

const EVENT_SIZE = 144;
const EVENT = { kill: 0, roundStart: 1, roundEnd: 2 } as const;

/** Who won each round, from the final score. This is what the match result is built on. */
export function roundsFromScores(scores: [number, number][]): Round[] {
  let previous: [number, number] = [0, 0];
  return scores.map((score, i) => {
    const winnerTeam = score[0] > previous[0] ? 0 : score[1] > previous[1] ? 1 : null;
    previous = score;
    return { round: i + 1, startMs: null, endMs: null, winnerTeam };
  });
}

export interface Timeline {
  /** Start and end per round number. */
  times: Map<number, { startMs: number; endMs: number | null }>;
  kills: Kill[];
}

export function parseTimeline(buf: Buffer): Timeline {
  const count = buf.readUInt32LE(4);
  if (8 + count * EVENT_SIZE > buf.length) throw new Error('timeLineEvent: truncated');
  const times: Timeline['times'] = new Map();
  const kills: Kill[] = [];
  let round: number | null = null;
  for (let i = 0; i < count; i++) {
    const at = 8 + i * EVENT_SIZE;
    const type = buf.readUInt32LE(at);
    const time = u64(buf, at + 128);
    const arg = buf.readUInt32LE(at + 136);
    if (type === EVENT.roundStart) {
      round = arg;
      times.set(round, { startMs: time, endMs: null });
    } else if (type === EVENT.roundEnd) {
      const current = round === null ? undefined : times.get(round);
      if (current) current.endMs = time;
    } else if (type === EVENT.kill) {
      kills.push({
        atMs: time,
        round,
        killer: wstr(buf, at + 4),
        victim: wstr(buf, at + 66),
        killerTeam: arg as Team,
        code: buf.readUInt32LE(at + 140),
      });
    }
  }
  return { times, kills };
}
