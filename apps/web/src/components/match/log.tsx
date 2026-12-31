import { SwordIcon } from 'lucide-react';
import { bodyClass, Panel } from '@/components/panel';
import { ResultMark } from '@/components/result-mark';
import type { MatchData } from '@/lib/api';
import { clock } from '@/lib/time';
import { getTranslation } from '@/lib/server';
import { cn } from '@/lib/utils';

// Time, who, whom: the two names meet in the middle.
const COLUMNS = 'grid-cols-[3.5rem_1fr_1rem_1fr]';

/** Who killed whom, round by round, seen from the team `left`. */
export async function MatchLog({ rounds, kills, left }: Pick<MatchData, 'rounds' | 'kills'> & { left: number }) {
  const { t } = await getTranslation();
  const side = (teamNumber: number) => (teamNumber === left ? 0 : 1);
  return (
    <Panel title={t('match.log')} className="min-w-0">
      {rounds.map((round) => {
        const won = round.winner_team === null ? null : round.winner_team === left;
        const log = kills.filter((k) => k.round === round.round);
        return (
          <div key={round.round} className="border-b last:border-b-0">
            <div className="flex items-center gap-3 bg-muted px-3 py-2">
              <ResultMark won={won} />
              <h3 className="font-medium">
                {t('match.round')} {round.round}
              </h3>
              {round.start_ms !== null && round.end_ms !== null && (
                <span className="ml-auto text-muted-foreground tabular-nums">
                  {clock(round.end_ms - round.start_ms)}
                </span>
              )}
            </div>
            {log.map((k) => (
              <div key={k.seq} className={bodyClass(COLUMNS)}>
                <span className="text-left text-muted-foreground">{clock(k.at_ms - (round.start_ms ?? 0))}</span>
                <span className={cn('truncate font-medium', side(k.killer_team) ? 'text-loss' : 'text-win')}>
                  {k.killer}
                </span>
                <SwordIcon aria-label="→" className="size-3.5 rotate-45 text-muted-foreground" />
                <span className={cn('truncate text-left', side(k.killer_team) ? 'text-win' : 'text-loss')}>
                  {k.victim}
                </span>
              </div>
            ))}
          </div>
        );
      })}
    </Panel>
  );
}
