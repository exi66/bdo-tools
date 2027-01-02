// The player files: where everyone was and what they had left, sampled evenly, and the skills pressed.
import { u64 } from './binary.ts';
import { decodeRecord } from './codec.ts';
import { readContainer } from './container.ts';

/** The game writes positions about this often. */
export const TRACK_STEP_MS = 250;

// Sections follow the trajectory in this order, each with records of a fixed size.
const SIZES: Record<number, number> = {
  3: 72, 4: 16, 5: 16, 6: 32, 7: 16, 8: 40, 9: 48, 10: 24, 11: 16, 12: 16, 13: 16, 14: 24, 15: 16, 20: 32, 25: 40,
  31: 24, 33: 40,
}; // prettier-ignore
const SECTION = { health: 4, mana: 5, stamina: 6, skill: 11 } as const;

const POINTS_AT = 9;
const POINT_SIZE = 24;

/** `[at, skill id, level]` */
export type SkillPress = [number, number, number];

/** Every series has one value per step, stored as the difference from the step before it. */
export interface PlayerTrack {
  userNo: number;
  x: number[];
  /** Height. */
  y: number[];
  z: number[];
  hp: number[];
  mp: number[];
  sp: number[];
  maxHp: number;
  maxMp: number;
  maxSp: number;
  skills: SkillPress[];
}

export interface Track {
  step: number;
  players: PlayerTrack[];
}

interface Section {
  at: number;
  count: number;
}

/** The value at every step: the last one written by then, and the first one before that. */
function sample<T>(count: number, steps: number, time: (i: number) => number, value: (i: number) => T): T[] {
  const out: T[] = [];
  let next = 0;
  for (let step = 0; step < steps; step++) {
    while (next + 1 < count && time(next + 1) <= step * TRACK_STEP_MS) next++;
    out.push(value(next));
  }
  return out;
}

const delta = (values: number[]) => values.map((v, i) => v - (values[i - 1] ?? 0));

export function parsePlayer(buf: Buffer, userNo: number, durationMs: number): PlayerTrack {
  const points = buf.readUInt32LE(5);
  const steps = Math.floor(durationMs / TRACK_STEP_MS) + 1;
  const sections = new Map<number, Section>();
  let at = POINTS_AT + points * POINT_SIZE;
  while (at + 5 <= buf.length) {
    const tag = buf.readUInt8(at);
    const count = buf.readUInt32LE(at + 1);
    const size = SIZES[tag] ?? 0;
    at += 5;
    // A section of unknown size hides where the next one starts.
    if (count && !size) break;
    if (at + count * size > buf.length) throw new Error(`player file: section ${tag} is truncated`);
    sections.set(tag, { at, count });
    at += count * size;
    // What follows the last section is not decoded.
    if (tag === 32) break;
  }

  const series = (tag: number, read: (at: number) => number) => {
    const section = sections.get(tag);
    if (!section?.count) throw new Error(`player file: section ${tag} is missing`);
    const record = (i: number) => section.at + i * SIZES[tag]!;
    return sample(section.count, steps, (i) => u64(buf, record(i)), (i) => read(record(i))); // prettier-ignore
  };
  const point = (i: number) => POINTS_AT + i * POINT_SIZE;
  const coordinate = (offset: number) =>
    sample(points, steps, (i) => u64(buf, point(i)), (i) => Math.round(buf.readFloatLE(point(i) + offset))); // prettier-ignore
  if (!points) throw new Error('player file: no trajectory');

  const hp = series(SECTION.health, (o) => Math.round(buf.readFloatLE(o + 8)));
  const mp = series(SECTION.mana, (o) => buf.readUInt32LE(o + 8));
  const sp = series(SECTION.stamina, (o) => buf.readUInt32LE(o + 12));
  const maxSp = Math.max(...series(SECTION.stamina, (o) => buf.readUInt32LE(o + 20)));

  const skill = sections.get(SECTION.skill);
  const skills: SkillPress[] = [];
  for (let i = 0; i < (skill?.count ?? 0); i++) {
    const o = skill!.at + i * SIZES[SECTION.skill]!;
    skills.push([u64(buf, o), buf.readUInt16LE(o + 10), buf.readUInt16LE(o + 8)]);
  }

  return {
    userNo,
    x: delta(coordinate(8)),
    y: delta(coordinate(12)),
    z: delta(coordinate(16)),
    hp: delta(hp),
    mp: delta(mp),
    sp: delta(sp),
    maxHp: Math.max(...hp),
    maxMp: Math.max(...mp),
    maxSp,
    skills,
  };
}

/** `players` are those of the parsed replay: their ids name the files. A replay may hold none of somebody. */
export function parseTrack(repz: Buffer, players: { id: number; userNo: number }[], durationMs: number): Track {
  const entries = readContainer(repz);
  const tracks = players.flatMap((p) => {
    const entry = entries.get(`${p.id}.rep`);
    return entry ? [parsePlayer(decodeRecord(entry.read()), p.userNo, durationMs)] : [];
  });
  if (!tracks.length) throw new Error('no player files');
  return { step: TRACK_STEP_MS, players: tracks };
}
