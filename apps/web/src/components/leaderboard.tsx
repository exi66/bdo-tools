'use client';

import { playerPath } from '@/lib/region';
import { ClassName, ClassPortrait } from '@/components/class-name';
import { ChevronDownIcon } from 'lucide-react';
import { Link } from '@/components/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { loadLeaderboard } from '@/app/actions';
import { Missing } from '@/components/missing';
import { RecentMarks } from '@/components/recent-marks';
import { Button } from '@/components/ui/button';
import type { LeaderboardFilter, LeaderboardRow } from '@/lib/api';
import { Rate } from '@/components/rate';
import { winRate } from '@/lib/format';
import { DimZero } from '@/components/dim-zero';
import { useLanguage } from '@/components/use-language';
import { toastError } from '@/lib/toast';
import { cn } from '@/lib/utils';

// A phone shows the place, the player with the class and the rating; the rest is on the player's page.
const COLUMNS =
  'grid grid-cols-[3rem_minmax(0,1fr)_4.5rem] items-center gap-x-2 px-3 text-right sm:grid-cols-[3.5rem_minmax(14rem,1fr)_5rem_3.5rem_3.5rem_3.5rem_7.5rem_4.5rem_2rem]';

/** As many classes as the game shows when a row is opened. */
const MAIN_CLASSES = 3;

function Row({ row, classIds }: { row: LeaderboardRow; classIds: number[] }) {
  const { t } = useTranslation();
  const lng = useLanguage();
  const [open, setOpen] = useState(false);
  const podium = row.place <= 3;
  const name = (c: { class_id: number; skill_branch: number }) => (
    <ClassName lng={lng} classId={c.class_id} branch={c.skill_branch} />
  );
  // With a class filter the row names the class it was found by.
  const main = row.classes.find((c) => classIds.includes(c.class_id)) ?? row.classes[0];

  return (
    <div className="border-b">
      <div
        className={cn(
          COLUMNS,
          'tabular-nums',
          podium ? 'bg-muted py-3 text-base hover:bg-foreground/10 sm:py-0' : 'py-1.5 hover:bg-foreground/5 sm:py-0',
        )}
      >
        <span className={cn('text-center', podium && 'text-4xl font-bold')}>{row.place}</span>
        <span className="flex items-center gap-3 text-left">
          {main && (
            <ClassPortrait
              classId={main.class_id}
              shape="small"
              className={cn('hidden w-auto sm:block', podium ? 'h-18' : 'h-12')}
            />
          )}
          <span>
            <Link href={playerPath(row.region, row.user_no)} className="font-medium hover:underline">
              {row.nickname}
            </Link>
            {main && <span className="block text-xs text-muted-foreground sm:whitespace-nowrap">{name(main)}</span>}
          </span>
        </span>
        <span className="max-sm:hidden">
          <Rate value={row.win_rate} />
        </span>
        <span className="text-win max-sm:hidden">
          <DimZero value={row.wins} />
        </span>
        <span className="max-sm:hidden">
          <DimZero value={row.draws} />
        </span>
        <span className="text-loss max-sm:hidden">
          <DimZero value={row.losses} />
        </span>
        <span className="contents max-sm:hidden">
          <RecentMarks recent={row.recent} userNo={row.user_no} />
        </span>
        {/* Outside the large font, or the dash would hang on the baseline of its tall line. */}
        {row.rating === null ? (
          <Missing />
        ) : (
          <span className={cn('font-semibold', podium ? 'text-3xl' : 'text-lg')}>{row.rating}</span>
        )}
        <Button
          variant="ghost"
          size="icon-sm"
          className="max-sm:hidden"
          aria-expanded={open}
          aria-label={t('stats.classes')}
          onClick={() => setOpen(!open)}
        >
          <ChevronDownIcon className={cn('transition-transform', open && 'rotate-180')} />
        </Button>
      </div>
      {open &&
        row.classes.slice(0, MAIN_CLASSES).map((c, i) => (
          <div
            key={`${c.class_id}/${c.skill_branch}`}
            className={cn(COLUMNS, 'border-t bg-muted/40 tabular-nums hover:bg-foreground/5 max-sm:hidden')}
          >
            <span />
            <span className="flex items-center gap-3 text-left">
              <ClassPortrait classId={c.class_id} shape="small" className="h-12 w-auto" />
              <span>
                <span className="block text-xs text-muted-foreground">
                  {t('stats.mainClass')} {i + 1}
                </span>
                {name(c)}
              </span>
            </span>
            <span>
              <Rate value={winRate(c.wins, c.wins + c.draws + c.losses)} />
            </span>
            <span className="text-win">
              <DimZero value={c.wins} />
            </span>
            <span>
              <DimZero value={c.draws} />
            </span>
            <span className="text-loss">
              <DimZero value={c.losses} />
            </span>
            <RecentMarks recent={c.recent} userNo={row.user_no} />
          </div>
        ))}
    </div>
  );
}

type Props = { filter: LeaderboardFilter; initial: LeaderboardRow[]; total: number };

export function Leaderboard({ filter, initial, total }: Props) {
  const { t } = useTranslation();
  const [rows, setRows] = useState(initial);
  const [offset, setOffset] = useState(initial.length);
  const [done, setDone] = useState(initial.length >= total);
  const [failed, setFailed] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);
  const busy = useRef(false);

  const more = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setFailed(false);
    try {
      const next = await loadLeaderboard({ ...filter, offset });
      // The list changes while it is being read, so a row may arrive twice.
      setRows((old) => {
        const seen = new Set(old.map((row) => row.user_no));
        return [...old, ...next.filter((row) => !seen.has(row.user_no))];
      });
      setOffset(offset + next.length);
      if (!next.length || offset + next.length >= total) setDone(true);
    } catch {
      setFailed(true);
      toastError(t('common.error'));
    } finally {
      busy.current = false;
    }
  }, [filter, offset, total, t]);

  // Observed again after every page, so a screen that is still not full asks for the next one.
  useEffect(() => {
    if (done || failed || !sentinel.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) void more();
      },
      { rootMargin: '600px' },
    );
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [more, done, failed]);

  return (
    <div className="border bg-card text-card-foreground sm:max-lg:overflow-x-auto">
      <div className="sm:max-lg:min-w-242">
        <div
          className={cn(
            COLUMNS,
            'sticky top-30 z-10 border-b bg-card py-2 text-xs text-muted-foreground max-sm:top-54 sm:max-lg:static',
          )}
        >
          <span className="text-center">{t('stats.place')}</span>
          <span className="text-left">{t('common.player')}</span>
          <span className="max-sm:hidden">{t('stats.winRate')}</span>
          <span className="max-sm:hidden">W</span>
          <span className="max-sm:hidden">D</span>
          <span className="max-sm:hidden">L</span>
          <span className="text-center max-sm:hidden">{t('stats.recent')}</span>
          <span>{t('stats.points')}</span>
          <span className="max-sm:hidden" />
        </div>
        {rows.map((row) => (
          <Row key={row.user_no} row={row} classIds={filter.classIds} />
        ))}
        <div ref={sentinel} />
        {failed && (
          <div className="flex justify-center p-3">
            <Button size="sm" variant="secondary" onClick={() => void more()}>
              {t('common.retry')}
            </Button>
          </div>
        )}
        {!done && !failed && <p className="p-3 text-center text-muted-foreground">…</p>}
      </div>
    </div>
  );
}
