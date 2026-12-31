import { notFound } from 'next/navigation';
import { cache } from 'react';
import { getPlayer } from '@/lib/api';
import { regionOf } from '@/lib/server';

// Shared by the metadata, the page and the preview image.
export const load = cache(async (slug: string, userNo: string) => {
  const region = regionOf(slug);
  if (!/^[1-9]\d{0,17}$/.test(userNo)) notFound();
  const player = await getPlayer(region, userNo);
  if (!player.nickname) notFound();
  return player;
});

export type Player = Awaited<ReturnType<typeof getPlayer>>;

/** A total over every collected match; the API gives averages per season. */
export const total = (player: Player, stat: 'avg_kills' | 'avg_deaths') =>
  player.totals.reduce((all, s) => all + Math.round(s[stat] * s.matches), 0);
