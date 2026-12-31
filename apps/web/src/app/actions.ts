'use server';

import { z } from 'zod';
import { getLeaderboard } from '@/lib/api';
import { env } from '@/lib/server';

// Called from the browser, so nothing about the arguments is taken on trust.
const Input = z.object({
  region: z.string(),
  classIds: z.array(z.number().int()).max(64),
  search: z.string().max(64).optional(),
  season: z.string().max(64).optional(),
  offset: z.number().int().min(0).max(100_000),
});

export async function loadLeaderboard(input: z.input<typeof Input>) {
  const { offset, ...filter } = Input.parse(input);
  if (!env().regions.includes(filter.region)) throw new Error('unknown region');
  return (await getLeaderboard(filter, offset)).rows;
}
