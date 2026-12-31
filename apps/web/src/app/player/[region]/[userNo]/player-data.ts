import { notFound } from 'next/navigation';
import { cache } from 'react';
import { getPlayer } from '@/lib/api';
import { env } from '@/lib/server';

// Shared by the metadata, the page and the preview image.
export const load = cache(async (region: string, userNo: string) => {
  if (!env().regions.includes(region) || !/^[1-9]\d{0,17}$/.test(userNo)) notFound();
  const player = await getPlayer(region, userNo);
  if (!player.nickname) notFound();
  return player;
});

/** A total over every collected match; the API gives averages per season. */
export const total = (player: Awaited<ReturnType<typeof getPlayer>>, stat: 'avg_kills' | 'avg_deaths') =>
  player.totals.reduce((all, s) => all + Math.round(s[stat] * s.matches), 0);
