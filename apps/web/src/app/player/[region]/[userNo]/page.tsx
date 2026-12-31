import { ClassName, ClassPortrait } from '@/components/class-name';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache, type ReactNode } from 'react';
import { Crumbs } from '@/components/crumbs';
import { AverageLabel } from '@/components/average-label';
import { KillRatio } from '@/components/kill-ratio';
import { Missing } from '@/components/missing';
import { PlayerClasses } from '@/components/player-classes';
import { PlayerLink } from '@/components/player-link';
import { PlayerMatches } from '@/components/player-matches';
import { bodyClass, headClass, Panel } from '@/components/panel';
import { getPlayer } from '@/lib/api';
import { fraction, percent, whole } from '@/lib/format';
import { DimZero } from '@/components/dim-zero';
import { classLabel } from '@/lib/game';
import { env, getTranslation } from '@/lib/server';
import { cn } from '@/lib/utils';

type Props = { params: Promise<{ region: string; userNo: string }> };

const TOTAL_COLUMNS =
  'grid-cols-3 gap-y-2 max-sm:items-end sm:grid-cols-[minmax(6rem,1fr)_3.5rem_4rem_3rem_3rem_4rem_3.5rem_7rem_7rem_7rem] sm:gap-y-0';

/** A number of the totals; it carries its own heading where the table has none. */
function Total({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <span>
      <span className="block text-xs text-muted-foreground sm:hidden">{label}</span>
      {children}
    </span>
  );
}

/** A number of the profile: a card of its own on a phone, a column of the row on a wide screen. */
const STAT = 'border bg-muted px-2 py-3 text-center sm:border-0 sm:bg-transparent sm:p-0 sm:text-right';

// Shared by the metadata and the page.
const load = cache(async (region: string, userNo: string) => {
  if (!env().regions.includes(region) || !/^[1-9]\d{0,17}$/.test(userNo)) notFound();
  const player = await getPlayer(region, userNo);
  if (!player.nickname) notFound();
  return player;
});

/** What Discord and others show for a link to this page. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { region, userNo } = await params;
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
  const title = `${player.nickname} (${region})`;
  const description = lines.join('\n') || t('app.description');
  return { title, description, openGraph: { title, description, siteName: 'bdo-solare' } };
}

export default async function PlayerPage({ params }: Props) {
  const { region, userNo } = await params;
  const player = await load(region, userNo);
  const { lng, t } = await getTranslation();
  const winRate = (wins: number, total: number) =>
    total ? <DimZero value={percent((100 * wins) / total)} /> : <Missing />;
  const className = (c: { class_id: number; skill_branch: number }) => (
    <ClassName lng={lng} classId={c.class_id} branch={c.skill_branch} />
  );
  const { standing } = player;
  const ratio = (kills: number, deaths: number) => (
    <KillRatio kills={kills} deaths={deaths} flawless={t('stats.flawless')} />
  );
  const rating = standing?.rating ?? player.totals[0]?.last_rating;
  /** A total over every collected match; the API gives averages per season. */
  const total = (stat: 'avg_kills' | 'avg_deaths') =>
    player.totals.reduce((all, s) => all + Math.round(s[stat] * s.matches), 0);
  return (
    <>
      <Crumbs items={[{ label: t('nav.leaderboard'), href: '/' }, { label: player.nickname! }]} />

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">{t('titles.profile')}</h2>
        {/* Separate boxes on a phone; `contents` puts their parts back into one row on a wide screen. */}
        <div className="flex flex-col gap-2 tabular-nums sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-8 sm:gap-y-3 sm:border sm:bg-muted sm:px-4 sm:py-5">
          <div className="flex items-center gap-4 border bg-muted p-4 sm:contents">
            {standing && <span className="text-2xl font-bold sm:text-4xl">{standing.place}</span>}
            {standing?.classes[0] && (
              <ClassPortrait classId={standing.classes[0].class_id} className="size-14 sm:-mr-4 sm:size-16" />
            )}
            <div className="mr-auto min-w-0">
              <h1 className="text-2xl font-bold break-words">{player.nickname}</h1>
              <p className="text-muted-foreground">
                {region}
                {standing?.classes[0] && (
                  <>
                    <span className="max-sm:hidden"> · </span>
                    <span className="max-sm:block">{className(standing.classes[0])}</span>
                  </>
                )}
              </p>
            </div>
          </div>
          {/* A card for each number on a phone: rating, win rate and K/D above, W, D, L below. */}
          <div className="grid grid-cols-3 gap-2 sm:contents">
            {standing && (
              <>
                {[
                  [
                    t('stats.winRate'),
                    standing.win_rate === null ? <Missing /> : percent(standing.win_rate),
                    'max-sm:order-2',
                  ],
                  ['W', <DimZero key="wins" value={standing.wins} />, 'max-sm:order-4 sm:-ml-5 sm:w-14'],
                  ['D', <DimZero key="draws" value={standing.draws} />, 'max-sm:order-5 sm:-ml-5 sm:w-14'],
                  ['L', <DimZero key="losses" value={standing.losses} />, 'max-sm:order-6 sm:-ml-5 sm:w-14'],
                ].map(([label, value, place]) => (
                  <div key={String(label)} className={cn(STAT, String(place))}>
                    <div className="text-xs text-muted-foreground">{label}</div>
                    <div className="text-lg">{value}</div>
                  </div>
                ))}
              </>
            )}
            <div className={cn(STAT, 'max-sm:order-3')}>
              <div className="text-xs text-muted-foreground">K/D</div>
              <div className="flex justify-center text-lg sm:justify-end">
                {player.totals.length ? ratio(total('avg_kills'), total('avg_deaths')) : <Missing />}
              </div>
            </div>
            <div className={cn(STAT, 'max-sm:order-1')}>
              <div className="text-xs text-muted-foreground">{t('stats.rating')}</div>
              <div className="text-lg font-semibold sm:flex sm:h-9 sm:items-center sm:justify-end sm:text-3xl">
                {rating ?? <Missing />}
              </div>
            </div>
          </div>
        </div>
      </section>
      <PlayerLink authUrl={env().authUrl} region={region} userNo={userNo} />
      {standing && standing.classes.length > 0 && (
        <PlayerClasses classes={standing.classes} userNo={standing.user_no} />
      )}

      {player.totals.length > 0 && (
        <Panel title={t('player.collected')} className="min-w-0 sm:min-w-216">
          <div className={cn(headClass(TOTAL_COLUMNS), 'max-sm:hidden')}>
            <span className="text-left">{t('common.season')}</span>
            <span>{t('stats.matches')}</span>
            <span>{t('stats.winRate')}</span>
            <AverageLabel>{t('match.kills')}</AverageLabel>
            <AverageLabel>{t('match.deaths')}</AverageLabel>
            <AverageLabel>K/D</AverageLabel>
            <AverageLabel>{t('stats.cc')}</AverageLabel>
            <AverageLabel>{t('stats.damage')}</AverageLabel>
            <AverageLabel>{t('stats.taken')}</AverageLabel>
            <AverageLabel>{t('stats.recovery')}</AverageLabel>
          </div>
          {player.totals.map((s) => (
            <div key={s.season ?? ''} className={bodyClass(TOTAL_COLUMNS)}>
              <span className="col-span-3 text-left font-medium sm:col-span-1 sm:font-normal">
                {s.season ?? t('common.noSeason')}
              </span>
              <Total label={t('stats.matches')}>{s.matches}</Total>
              <Total label={t('stats.winRate')}>{winRate(s.wins, s.matches)}</Total>
              <Total label={`AVG ${t('match.kills')}`}>
                <DimZero value={fraction(s.avg_kills)} />
              </Total>
              <Total label={`AVG ${t('match.deaths')}`}>
                <DimZero value={fraction(s.avg_deaths)} />
              </Total>
              <Total label="AVG K/D">{ratio(s.avg_kills, s.avg_deaths)}</Total>
              <Total label={`AVG ${t('stats.cc')}`}>
                <DimZero value={fraction(s.avg_cc)} />
              </Total>
              <Total label={`AVG ${t('stats.damage')}`}>
                <DimZero value={whole(s.avg_damage_done)} />
              </Total>
              <Total label={`AVG ${t('stats.taken')}`}>
                <DimZero value={whole(s.avg_damage_taken)} />
              </Total>
              <Total label={`AVG ${t('stats.recovery')}`}>
                <DimZero value={whole(s.avg_recovery)} />
              </Total>
            </div>
          ))}
        </Panel>
      )}

      {player.matches.length > 0 && <PlayerMatches matches={player.matches} userNo={userNo} />}
    </>
  );
}
