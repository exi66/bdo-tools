import type { ReactNode } from 'react';
import { AverageLabel } from '@/components/average-label';
import { DimZero } from '@/components/dim-zero';
import { KillRatio } from '@/components/kill-ratio';
import { bodyClass, headClass, Panel } from '@/components/panel';
import { Missing } from '@/components/missing';
import { Rate } from '@/components/rate';
import { TierIcon } from '@/components/tier-icon';
import type { Player } from '@/lib/player-data';
import { fraction, whole, winRate } from '@/lib/format';
import { getTranslation } from '@/lib/server';
import { cn } from '@/lib/utils';

const TOTAL_COLUMNS =
  'grid-cols-3 gap-y-2 max-sm:items-end sm:grid-cols-[minmax(6rem,1fr)_3.5rem_4rem_3rem_3rem_4rem_3.5rem_7rem_7rem_7rem_6.5rem] sm:gap-y-0';

/** A number of the totals; it carries its own heading where the table has none. */
function Total({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <span>
      <span className="block text-xs text-muted-foreground sm:hidden">{label}</span>
      {children}
    </span>
  );
}

/** What the collected matches add up to, a row for every season. */
export async function PlayerTotals({ player }: { player: Player }) {
  const { t } = await getTranslation();
  const ratio = (kills: number, deaths: number) => (
    <KillRatio kills={kills} deaths={deaths} flawless={t('stats.flawless')} />
  );
  return (
    <Panel title={t('player.collected')} className="min-w-0 sm:min-w-240">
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
        <span>{t('stats.rating')}</span>
      </div>
      {player.totals.map((s) => (
        <div key={s.season ?? ''} className={bodyClass(TOTAL_COLUMNS)}>
          <span className="col-span-3 text-left font-medium sm:col-span-1 sm:font-normal">
            {s.season ?? t('common.noSeason')}
          </span>
          <Total label={t('stats.matches')}>{s.matches}</Total>
          <Total label={t('stats.winRate')}>
            <Rate value={winRate(s.wins, s.matches)} />
          </Total>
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
          {/* What the season ended with, or what it is now. */}
          <Total label={t('stats.rating')}>
            {s.last_rating === null ? (
              <Missing />
            ) : (
              <span className="inline-flex items-center gap-1.5 align-middle font-medium">
                <TierIcon rating={s.last_rating} place={player.places.get(s.season)} className="size-6" />
                {s.last_rating}
              </span>
            )}
          </Total>
        </div>
      ))}
    </Panel>
  );
}
