'use client';

import { ClassName } from '@/components/class-name';
import { Link } from '@/components/link';
import { useTranslation } from 'react-i18next';
import { DimZero } from '@/components/dim-zero';
import { LocalTime } from '@/components/local-time';
import { Missing } from '@/components/missing';
import { bodyClass, headClass, Panel } from '@/components/panel';
import { ResultMark } from '@/components/result-mark';
import { useSort } from '@/components/sort';
import type { PlayerMatch } from '@/lib/api';
import { signed } from '@/lib/format';
import { useLanguage } from '@/components/use-language';
import { cn } from '@/lib/utils';

// A phone shows when, the score and the rating; the rest is on the match's page.
const COLUMNS =
  'grid-cols-[minmax(0,1fr)_3.5rem_6rem] sm:grid-cols-[10rem_5rem_minmax(10rem,1fr)_3rem_3rem_3rem_6rem_6rem_8rem_7rem]';

/** Rounds won minus rounds lost, from the player's side. */
const margin = (m: PlayerMatch) =>
  m.score ? (m.score.score_team0 - m.score.score_team1) * (m.team === 0 ? 1 : -1) : 0;

// In the order of the sortable columns.
const VALUES = [
  (m: PlayerMatch) => (m.played_at ? Date.parse(m.played_at) : 0),
  margin,
  (m: PlayerMatch) => m.kills,
  (m: PlayerMatch) => m.deaths,
  (m: PlayerMatch) => m.cc_applied,
  (m: PlayerMatch) => m.damage_done,
  (m: PlayerMatch) => m.damage_taken,
  (m: PlayerMatch) => m.recovery,
  (m: PlayerMatch) => m.rating ?? 0,
];

export function PlayerMatches({ matches, userNo }: { matches: PlayerMatch[]; userNo: string }) {
  const { t } = useTranslation();
  const lng = useLanguage();
  const { sorted, header } = useSort(VALUES, { column: 0, ascending: false });

  return (
    <Panel title={t('player.recent')} className="min-w-0 sm:min-w-276">
      <div className={headClass(COLUMNS)}>
        {header(0, t('stats.date'), 'justify-start')}
        {header(1, t('stats.score'), 'justify-center')}
        <span className="text-left max-sm:hidden">{t('common.class')}</span>
        {/* `contents` keeps these cells of the grid; a phone has none of them. */}
        <span className="contents max-sm:hidden">
          {header(2, t('match.kills'))}
          {header(3, t('match.deaths'))}
          {header(4, t('stats.cc'))}
          {header(5, t('stats.damage'))}
          {header(6, t('stats.taken'))}
          {header(7, t('stats.recovery'))}
        </span>
        {header(8, t('stats.rating'))}
      </div>
      {sorted(matches).map((m) => {
        const score = m.score && [m.score.score_team0, m.score.score_team1];
        const color = m.won === null ? 'text-muted-foreground' : m.won ? 'text-win' : 'text-loss';
        return (
          <Link key={m.match_id} href={`/solare/match/${m.match_id}?player=${userNo}`} className={bodyClass(COLUMNS)}>
            <span className="text-left max-sm:text-xs">
              {m.played_at ? <LocalTime value={m.played_at} lng={lng} /> : <Missing />}
            </span>
            <span className={cn('flex items-center justify-center gap-2 font-medium', color)}>
              <ResultMark won={m.won} />
              {score && `${score[m.team]}:${score[1 - m.team]}`}
            </span>
            <span className="text-left max-sm:hidden">
              <ClassName lng={lng} classId={m.class_id} branch={m.skill_branch} />
            </span>
            <span className="max-sm:hidden">
              <DimZero value={m.kills} />
            </span>
            <span className="max-sm:hidden">
              <DimZero value={m.deaths} />
            </span>
            <span className="max-sm:hidden">
              <DimZero value={m.cc_applied} />
            </span>
            <span className="max-sm:hidden">
              <DimZero value={m.damage_done} />
            </span>
            <span className="max-sm:hidden">
              <DimZero value={m.damage_taken} />
            </span>
            <span className="max-sm:hidden">
              <DimZero value={m.recovery} />
            </span>
            <span className="whitespace-nowrap">
              {m.rating ?? <Missing />}
              {m.rating_change !== null && <span className={cn('ml-1', color)}>({signed(m.rating_change)})</span>}
            </span>
          </Link>
        );
      })}
    </Panel>
  );
}
