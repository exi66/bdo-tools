'use client';

import { ClassName, ClassPortrait } from '@/components/class-name';
import { useTranslation } from 'react-i18next';
import { DimZero } from '@/components/dim-zero';
import { KillRatio } from '@/components/kill-ratio';
import { Missing } from '@/components/missing';
import { bodyClass, headClass, Panel } from '@/components/panel';
import { RecentMarks } from '@/components/recent-marks';
import { useSort } from '@/components/sort';
import type { LeaderboardRow } from '@/lib/api';
import { Rate } from '@/components/rate';
import { winRate } from '@/lib/format';
import { useLanguage } from '@/components/use-language';

// A phone shows the class, its win rate and K/D.
const COLUMNS =
  'grid-cols-[minmax(0,1fr)_4rem_3rem] sm:grid-cols-[minmax(12rem,1fr)_5.5rem_3.5rem_3.5rem_3.5rem_4.5rem_7.5rem]';

/** As many classes as the game calls main. */
const MAIN_CLASSES = 3;

type Class = LeaderboardRow['classes'][number] & { main: number };

const games = (c: Class) => c.wins + c.draws + c.losses;

// In the order of the columns. A class without games sorts below any that has them.
const VALUES = [
  (c: Class) => (games(c) ? c.wins / games(c) : -1),
  (c: Class) => c.wins,
  (c: Class) => c.draws,
  (c: Class) => c.losses,
  (c: Class) => (games(c) ? c.kills / (c.deaths || 1) : -1),
];

/** `classes` come most played first, by the game's own list; that is how it names the main characters. */
export function PlayerClasses({ classes, userNo }: { classes: LeaderboardRow['classes']; userNo: number }) {
  const { t } = useTranslation();
  const lng = useLanguage();
  const { sorted, header } = useSort(VALUES);
  const rows = classes.map((c, i) => ({ ...c, main: i + 1 }));

  return (
    <Panel title={t('stats.classes')} className="min-w-0 sm:min-w-216">
      <div className={headClass(COLUMNS)}>
        <span className="text-left">{t('common.class')}</span>
        {header(0, t('stats.winRate'))}
        {/* `contents` keeps these cells of the grid; a phone has none of them. */}
        <span className="contents max-sm:hidden">
          {header(1, 'W')}
          {header(2, 'D')}
          {header(3, 'L')}
        </span>
        {header(4, 'K/D')}
        <span className="text-center max-sm:hidden">{t('stats.recent')}</span>
      </div>
      {sorted(rows).map((c) => (
        <div key={`${c.class_id}/${c.skill_branch}`} className={bodyClass(COLUMNS)}>
          <span className="flex items-center gap-3 text-left">
            <ClassPortrait classId={c.class_id} className="size-9" />
            <span>
              {c.main <= MAIN_CLASSES && (
                <span className="block text-xs text-muted-foreground">
                  {t('stats.mainClass')} {c.main}
                </span>
              )}
              <ClassName lng={lng} classId={c.class_id} branch={c.skill_branch} />
            </span>
          </span>
          <span>
            <Rate value={winRate(c.wins, games(c))} />
          </span>
          <span className="text-win max-sm:hidden">
            <DimZero value={c.wins} />
          </span>
          <span className="max-sm:hidden">
            <DimZero value={c.draws} />
          </span>
          <span className="text-loss max-sm:hidden">
            <DimZero value={c.losses} />
          </span>
          <span>
            {games(c) ? <KillRatio kills={c.kills} deaths={c.deaths} flawless={t('stats.flawless')} /> : <Missing />}
          </span>
          <span className="max-sm:hidden">
            <RecentMarks recent={c.recent} userNo={userNo} />
          </span>
        </div>
      ))}
    </Panel>
  );
}
