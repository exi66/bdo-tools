'use client';

import { playerPath } from '@/lib/region';
import { ClassName, ClassPortrait } from '@/components/class-name';
import { Link } from '@/components/link';
import { useTranslation } from 'react-i18next';
import { useSort } from '@/components/sort';
import type { MatchMember } from '@/lib/api';
import { signed } from '@/lib/format';
import { DimZero } from '@/components/dim-zero';
import { useLanguage } from '@/components/use-language';
import { cn } from '@/lib/utils';

// On a phone a player is a card: who on top, the labelled numbers in two rows of three under it.
const COLUMNS =
  'grid grid-cols-3 items-center gap-x-2 gap-y-2 px-3 text-right sm:grid-cols-[minmax(7rem,1fr)_3rem_3rem_3.5rem_7.5rem_7.5rem_7.5rem]';

const SORTABLE = [
  { key: 'match.kills', value: (p: MatchMember) => p.kills },
  { key: 'match.deaths', value: (p: MatchMember) => p.deaths },
  { key: 'stats.cc', value: (p: MatchMember) => p.cc_applied },
  { key: 'stats.damage', value: (p: MatchMember) => p.damage_done },
  { key: 'stats.taken', value: (p: MatchMember) => p.damage_taken },
  { key: 'stats.recovery', value: (p: MatchMember) => p.recovery },
] as const;

const VALUES = SORTABLE.map((column) => column.value);

type Props = {
  region: string;
  /** In the order of the page: the first one is blue, the second red. */
  teams: { number: number; players: MatchMember[] }[];
  viewerNo?: number;
};

/** Both teams of a match. A column sorts the players within each of them. */
export function MatchTeams({ region, teams, viewerNo }: Props) {
  const { t } = useTranslation();
  const lng = useLanguage();
  // One order for both teams.
  const { sorted, header } = useSort(VALUES);

  return teams.map((team, side) => (
    <div
      key={team.number}
      className={cn('flex flex-col max-sm:gap-2 sm:border-l-4', side ? 'sm:border-l-loss' : 'sm:border-l-win')}
    >
      <div className={cn(COLUMNS, 'text-xs text-muted-foreground max-sm:px-0 sm:border-y sm:py-2')}>
        <span className={cn('text-left font-medium max-sm:col-span-3', side ? 'text-loss' : 'text-win')}>
          {t('match.team')} {team.number + 1}
        </span>
        {/* `contents` keeps these cells of the grid; cards have no heading to sort by. */}
        <span className="contents max-sm:hidden">{SORTABLE.map((column, i) => header(i, t(column.key)))}</span>
      </div>
      {sorted(team.players).map((p) => (
        <div
          key={p.user_no}
          aria-current={p.user_no === viewerNo ? 'true' : undefined}
          className={cn(
            COLUMNS,
            'py-2 tabular-nums max-sm:border max-sm:border-l-4 sm:border-b sm:last:border-b-0',
            side ? 'max-sm:border-l-loss' : 'max-sm:border-l-win',
            // The row of whoever's match it is.
            p.user_no === viewerNo ? 'bg-foreground/10 hover:bg-foreground/15' : 'bg-card hover:bg-foreground/5',
          )}
        >
          <span className="flex items-center gap-2 text-left max-sm:col-span-3">
            <ClassPortrait classId={p.class_id} className="size-9" />
            <span>
              <Link href={playerPath(region, p.user_no)} className="font-medium hover:underline">
                {p.nickname}
              </Link>
              {p.rating !== null && (
                <span className="ml-2 text-muted-foreground">
                  {p.rating}
                  {p.rating_change !== null && ` (${signed(p.rating_change)})`}
                </span>
              )}
              <span className="block text-xs text-muted-foreground">
                <ClassName lng={lng} classId={p.class_id} branch={p.skill_branch} />
              </span>
            </span>
          </span>
          {SORTABLE.map((column) => (
            <span key={column.key}>
              <span className="block text-xs text-muted-foreground sm:hidden">{t(column.key)}</span>
              <DimZero value={column.value(p)} />
            </span>
          ))}
        </div>
      ))}
    </div>
  ));
}
