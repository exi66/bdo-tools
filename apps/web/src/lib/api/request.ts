// The read-only statistics API (PostgREST) of apps/api.
import { z } from 'zod';
import { env } from '../server';

export async function request<T extends z.ZodType>(
  row: T,
  view: string,
  query: Record<string, string>,
  headers: Record<string, string> = {},
): Promise<{ rows: z.infer<T>[]; total: number | null }> {
  const response = await fetch(`${env().apiInternalUrl}/${view}?${new URLSearchParams(query)}`, {
    headers,
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`${view}: HTTP ${response.status}`);
  const total = Number(response.headers.get('content-range')?.split('/')[1]);
  return { rows: z.array(row).parse(await response.json()), total: Number.isFinite(total) ? total : null };
}

export const eq = (value: string | number) => `eq.${value}`;
