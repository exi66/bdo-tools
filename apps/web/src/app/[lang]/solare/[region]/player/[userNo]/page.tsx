import type { Metadata } from 'next';
import { Crumbs } from '@/components/crumbs';
import { PlayerClasses } from '@/components/player/classes';
import { PlayerLink } from '@/components/player/link';
import { PlayerMatches } from '@/components/player/matches';
import { PlayerSummary } from '@/components/player/summary';
import { PlayerTotals } from '@/components/player/totals';
import { classLabel } from '@/lib/game';
import { percent } from '@/lib/format';
import { load } from '@/lib/player-data';
import { ladderPath } from '@/lib/region';
import { getTranslation, regionOf } from '@/lib/server';

type Props = { params: Promise<{ region: string; userNo: string }> };

/** What Discord and others show for a link to this page. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { region: slug, userNo } = await params;
  const region = regionOf(slug);
  const player = await load(region, userNo);
  const { lng, t } = await getTranslation();
  const rating = player.totals[0]?.last_rating;
  const lines: string[] = [];
  const standing = player.standing;
  if (standing) {
    const { place, wins, draws, losses, win_rate, classes } = standing;
    lines.push(`${t('stats.place')} ${place} · ${wins}/${draws}/${losses} (${percent(win_rate ?? 0)})`);
    lines.push(classes.map((c) => classLabel(lng, c.class_id)).join(', '));
  }
  if (rating) lines.unshift(`${t('stats.rating')} ${rating}`);
  const title = `${player.nickname} (${region}) | ${t('nav.solare')}`;
  const description = lines.join('\n') || t('app.description');
  return {
    title,
    description,
    openGraph: { title, description, siteName: 'bdo.exi.moe' },
    // The picture is drawn by opengraph-image.tsx; this shows it full width.
    twitter: { card: 'summary_large_image' },
  };
}

export default async function PlayerPage({ params }: Props) {
  const { region: slug, userNo } = await params;
  const region = regionOf(slug);
  const player = await load(region, userNo);
  const { t } = await getTranslation();
  const { standing } = player;
  return (
    <>
      <Crumbs items={[{ label: t('nav.leaderboard'), href: ladderPath(region) }, { label: player.nickname! }]} />
      <PlayerSummary player={player} region={region} />
      <PlayerLink region={region} userNo={userNo} />
      {standing && standing.classes.length > 0 && (
        <PlayerClasses classes={standing.classes} userNo={standing.user_no} />
      )}
      {player.totals.length > 0 && <PlayerTotals player={player} />}
      {player.matches.length > 0 && <PlayerMatches matches={player.matches} userNo={userNo} />}
    </>
  );
}
