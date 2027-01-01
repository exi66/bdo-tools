import type { Character, RosterEntry } from './match.ts';

export type Team = 0 | 1;

export interface Round {
  round: number;
  startMs: number | null;
  endMs: number | null;
  winnerTeam: Team | null;
}

export interface Kill {
  atMs: number;
  round: number | null;
  killer: string;
  victim: string;
  killerTeam: Team;
  /** Meaning unknown, possibly the damage source. */
  code: number;
}

export interface Player extends RosterEntry {
  character: Character | null;
}

export interface Replay {
  parserVersion: number;
  gameVersion: number | null;
  durationMs: number | null;
  /** Centre of the arena in game coordinates. */
  arena: { x: number; z: number } | null;
  /** Rounds won by team 0 and team 1. */
  score: [number, number] | null;
  winnerTeam: Team | null;
  rounds: Round[];
  kills: Kill[];
  players: Player[];
  /** Non-fatal problems: the affected part is missing, the rest is valid. */
  warnings: string[];
}
