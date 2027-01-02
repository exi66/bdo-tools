import { describe, expect, it } from 'vitest';
import { packFlags, placeAt, roundAfter } from '@/components/match/replay/data';

describe('packFlags', () => {
  it('puts flags that would cover each other into rows', () => {
    const flags = [0, 10, 200].map((x) => ({ x, width: 50 }));
    expect(packFlags(flags, 1000).map((f) => f.row)).toEqual([0, 1, 0]);
  });

  it('turns a flag back when there is no room before the end', () => {
    const [flag] = packFlags([{ x: 990, width: 50 }], 1000);
    expect(flag).toMatchObject({ flipped: true, start: 940, row: 0 });
  });
});

describe('placeAt', () => {
  const walker = { x: [0, 100, 9000], y: [0, 20, 20], z: [0, 0, 0] };

  it('is between two samples', () => {
    expect(placeAt(walker, 250, 125)).toEqual({ x: 50, y: 10, z: 0 });
  });

  it('does not walk to where somebody was put back', () => {
    expect(placeAt(walker, 250, 375)).toEqual({ x: 100, y: 20, z: 0 });
  });

  it('stays at the last sample after it', () => {
    expect(placeAt(walker, 250, 10_000)).toEqual({ x: 9000, y: 20, z: 0 });
  });
});

describe('roundAfter', () => {
  const rounds = [{ round: 1 }, { round: 2 }];

  it('is the next one once the watched has played out', () => {
    expect(roundAfter(rounds, 1, true)).toEqual({ round: 2 });
    expect(roundAfter(rounds, 1, false)).toBeNull();
  });

  it('is none after the last', () => {
    expect(roundAfter(rounds, 2, true)).toBeNull();
  });
});
