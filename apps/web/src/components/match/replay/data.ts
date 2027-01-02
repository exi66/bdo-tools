// What the parts of the replay player share.
import type { MatchData } from '@/lib/api';
import type { MatchTrack } from '@/lib/api/schemas';

/** Emergency Escape (V), which everyone has, and how long it lasts as measured in the game. */
export const ESCAPE = { skill: 92, ms: 7000, icon: '/solare/skills/92.webp' };

export const SERIES = [
  { key: 'hp', max: 'maxHp', color: '#22b35a' },
  { key: 'mp', max: 'maxMp', color: '#3987e5' },
  { key: 'sp', max: 'maxSp', color: '#c98500' },
] as const;

export interface ReplayMember {
  user_no: number;
  nickname: string;
  team: number;
  class_id: number;
  skill_branch: number;
}

const sum = (deltas: number[]) => {
  let value = 0;
  return deltas.map((d) => (value += d));
};

export function decode(data: MatchTrack['data'], players: ReplayMember[]) {
  return players.flatMap((player) => {
    const track = data.players.find((p) => p.userNo === player.user_no);
    if (!track) return [];
    const { x, y, z, hp, mp, sp } = track;
    return [{ ...player, ...track, x: sum(x), y: sum(y), z: sum(z), hp: sum(hp), mp: sum(mp), sp: sum(sp) }];
  });
}
export type Fighter = ReturnType<typeof decode>[number];

/** The round being watched and the moment in it. */
export interface Moment {
  fighters: Fighter[];
  kills: MatchData['kills'];
  /** The team shown as one's own. */
  left: number;
  step: number;
  from: number;
  to: number;
  at: number;
}

/** The index of a moment in the series. */
export const sampleAt = ({ step, fighters }: Pick<Moment, 'step' | 'fighters'>, ms: number) =>
  Math.min((fighters[0]?.x.length ?? 1) - 1, Math.max(0, Math.floor(ms / step)));

/** When the fighter used the escape in this round: once, as it is ready again only for the next. */
export const escapeOf = (fighter: Fighter, { from, to }: Pick<Moment, 'from' | 'to'>) =>
  fighter.skills.find(([ms, skill]) => skill === ESCAPE.skill && ms >= from && ms <= to)?.[0];

export const teamColor = (team: number, left: number) => (team === left ? 'var(--win)' : 'var(--loss)');

/** A longer step between two samples is not a way walked: somebody was put back to the start. */
const JUMP = 2500;

export const jumps = (f: Pick<Fighter, 'x' | 'z'>, from: number, to: number) =>
  Math.hypot(f.x[to]! - f.x[from]!, f.z[to]! - f.z[from]!) > JUMP;

/** Where somebody is at the moment watched: between two samples, so that walking is not a row of leaps. */
export function placeAt(f: Pick<Fighter, 'x' | 'y' | 'z'>, step: number, at: number) {
  const i = Math.min(f.x.length - 1, Math.max(0, Math.floor(at / step)));
  const next = Math.min(i + 1, f.x.length - 1);
  const share = jumps(f, i, next) ? 0 : Math.min(1, Math.max(0, at / step - i));
  const between = (series: number[]) => series[i]! + (series[next]! - series[i]!) * share;
  return { x: between(f.x), y: between(f.y), z: between(f.z) };
}

/** What is left of a team's HP, from 0 to 1. */
export function healthOf({ fighters, left }: Pick<Moment, 'fighters' | 'left'>, own: boolean, i: number) {
  const team = fighters.filter((f) => (f.team === left) === own);
  return team.reduce((sum, f) => sum + f.hp[i]! / (f.maxHp || 1), 0) / (team.length || 1);
}

/** The deaths and escapes of a round. */
export function marksOf(moment: Pick<Moment, 'fighters' | 'kills' | 'from' | 'to'>) {
  const { fighters, kills, from, to } = moment;
  return [
    ...fighters.flatMap((f) => {
      const at = escapeOf(f, moment);
      return at === undefined ? [] : [{ death: false, at, fighter: f }];
    }),
    ...kills.flatMap((k) => {
      const victim = fighters.find((f) => f.nickname === k.victim);
      return victim && k.at_ms >= from && k.at_ms <= to ? [{ death: true, at: k.at_ms, fighter: victim }] : [];
    }),
  ];
}

/**
 * Puts every flag into the highest row where it covers no other. A flag flies to the right of its pole, or to the left
 * when there is no room before the end.
 */
export function packFlags<T extends { x: number; width: number }>(flags: T[], width: number) {
  const rows: [number, number][][] = [];
  return flags
    .toSorted((a, b) => a.x - b.x)
    .map((flag) => {
      const flipped = flag.x + flag.width > width;
      const start = flipped ? flag.x - flag.width : flag.x;
      const end = start + flag.width;
      let row = rows.findIndex((taken) => taken.every(([a, b]) => end + 2 <= a || start >= b + 2));
      if (row === -1) row = rows.push([]) - 1;
      rows[row]!.push([start, end]);
      return { ...flag, flipped, start, row };
    });
}

/**
 * The round to go on with: the next one once the one watched has played out. Null to stay.
 */
export function roundAfter<T extends { round: number }>(rounds: T[], number: number | undefined, ended: boolean) {
  return (ended && rounds[rounds.findIndex((r) => r.round === number) + 1]) || null;
}

/** How long the escape of a fighter still lasts at the moment watched. */
export function escaping(f: Fighter, moment: Moment) {
  const escaped = escapeOf(f, moment);
  return escaped === undefined || moment.at < escaped ? 0 : Math.max(0, escaped + ESCAPE.ms - moment.at);
}

/** The arenas met so far, by their centres: they have models of their own. */
const ARENAS = [
  [533329, 532306],
  [408198, -201471],
  [-170963, -521750],
  [-441737, -541432],
  [454190, -294844],
] as const;

export const arenaOf = (arena: { x: number; z: number }) =>
  ARENAS.find(([x, z]) => Math.hypot(x - arena.x, z - arena.z) < 1000);
