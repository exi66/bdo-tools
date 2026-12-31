'use client';

import { ClassName, ClassPortrait } from '@/components/class-name';
import { useTranslation } from 'react-i18next';
import { AverageLabel } from '@/components/average-label';
import { DimZero } from '@/components/dim-zero';
import { KillRatio } from '@/components/kill-ratio';
import { Missing } from '@/components/missing';
import { bodyClass, headClass, Panel } from '@/components/panel';
import { useSort } from '@/components/sort';
import type { ClassStats } from '@/lib/api';
import { fraction, percent, whole } from '@/lib/format';
import { isLanguage } from '@/lib/i18n';

const COLUMNS = 'grid-cols-[minmax(14rem,1fr)_5.5rem_5rem_3.5rem_3.5rem_4.5rem_7rem_7.5rem]';

// In the order of the columns.
const VALUES = [
  (row: ClassStats) => row.pick_rate,
  (row: ClassStats) => row.win_rate ?? -1,
  (row: ClassStats) => row.avg_kills,
  (row: ClassStats) => row.avg_deaths,
  (row: ClassStats) => row.avg_kills / (row.avg_deaths || 1),
  (row: ClassStats) => row.avg_damage_done,
  (row: ClassStats) => row.avg_recovery,
];

export function ClassTable({ rows }: { rows: ClassStats[] }) {
  const { t, i18n } = useTranslation();
  const lng = isLanguage(i18n.language) ? i18n.language : 'ru';
  const { sorted, header } = useSort(VALUES, { column: 0, ascending: false });

  return (
    <Panel title={t('titles.classes')}>
      <div className={headClass(COLUMNS)}>
        <span className="text-left">{t('common.class')}</span>
        {header(0, t('stats.pickRate'))}
        {header(1, t('stats.winRate'))}
        {header(2, <AverageLabel>{t('match.kills')}</AverageLabel>)}
        {header(3, <AverageLabel>{t('match.deaths')}</AverageLabel>)}
        {header(4, <AverageLabel>K/D</AverageLabel>)}
        {header(5, <AverageLabel>{t('stats.damage')}</AverageLabel>)}
        {header(6, <AverageLabel>{t('stats.recovery')}</AverageLabel>)}
      </div>
      {sorted(rows).map((row) => (
        <div key={`${row.class_id}/${row.skill_branch}`} className={bodyClass(COLUMNS)}>
          <span className="flex items-center gap-3 text-left">
            <ClassPortrait classId={row.class_id} className="size-9" />
            <ClassName lng={lng} classId={row.class_id} branch={row.skill_branch} />
          </span>
          <span>{percent(row.pick_rate)}</span>
          <span>{row.win_rate === null ? <Missing /> : <DimZero value={percent(row.win_rate)} />}</span>
          <span>
            <DimZero value={fraction(row.avg_kills)} />
          </span>
          <span>
            <DimZero value={fraction(row.avg_deaths)} />
          </span>
          <span>
            <KillRatio kills={row.avg_kills} deaths={row.avg_deaths} flawless={t('stats.flawless')} />
          </span>
          <span>
            <DimZero value={whole(row.avg_damage_done)} />
          </span>
          <span>
            <DimZero value={whole(row.avg_recovery)} />
          </span>
        </div>
      ))}
    </Panel>
  );
}
