import { describe, expect, it } from 'vitest';
import { tierOf } from '@/lib/tiers';

describe('ranks of the arena', () => {
  it('go by hundreds of rating, and by place at the very top', () => {
    expect([0, 400, 401, 500, 801, 2300, 2301, 2401].map((rating) => tierOf(rating))).toEqual([
      21, 21, 20, 20, 16, 2, 1, 1,
    ]);
    expect([tierOf(2588, 1), tierOf(2588, 30), tierOf(2588, 31), tierOf(2400, 1)]).toEqual([22, 0, 1, 1]);
  });
});
