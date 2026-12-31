import { LocalTime } from '@/components/local-time';
import { MatchTeams } from '@/components/match/teams';
import { ResultMark } from '@/components/result-mark';
import type { MatchData } from '@/lib/api';
import { signed } from '@/lib/format';
import { clock } from '@/lib/time';
import { getTranslation } from '@/lib/server';
import { cn } from '@/lib/utils';

/** How the match went, seen from the team `left`, and everyone who played it. */
export async function MatchSummary({ data, left, viewerNo }: { data: MatchData; left: number; viewerNo?: number }) {
  const { match, players, rounds } = data;
  const { lng, t } = await getTranslation();
  const winner = match.score_team0 === match.score_team1 ? null : match.score_team0 > match.score_team1 ? 0 : 1;
  const team = (number: number) => players.filter((p) => p.team === number);
  const result = winner === null ? 'stats.draw' : winner === left ? 'stats.win' : 'stats.loss';
  // Without a viewer, or when theirs is unknown, nobody else's stands in: each player has their own.
  const viewer = players.find((p) => p.user_no === viewerNo);
  const change = viewer
    ? viewer.rating_change
    : (team(left).find((p) => p.rating_change !== null)?.rating_change ?? null);
  return (
    <section className="flex flex-col gap-2">
      <div className="text-card-foreground sm:overflow-x-auto sm:border sm:bg-card">
        <div className="max-sm:flex max-sm:flex-col max-sm:gap-2 sm:min-w-176">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-muted px-3 py-3 max-sm:border sm:gap-4 sm:px-4">
            <div className={cn('text-xl font-bold', winner !== null && (winner === left ? 'text-win' : 'text-loss'))}>
              {t(result)}
              {change !== null && ` (${signed(change)})`}
              <span className="block text-xs font-normal text-muted-foreground">
                {match.region}
                {match.season && ` · ${match.season}`}
              </span>
            </div>
            <div
              className="flex gap-4 px-2 max-sm:order-last max-sm:w-full max-sm:px-1 max-sm:pt-1"
              aria-label={`${match.score_team0}:${match.score_team1}`}
            >
              {rounds.map((r) => (
                <ResultMark
                  key={r.round}
                  won={r.winner_team === null ? null : r.winner_team === left}
                  className="scale-150"
                />
              ))}
            </div>
            <div className="text-right tabular-nums">
              {match.duration_ms !== null && <div className="text-lg">{clock(match.duration_ms)}</div>}
              <div className="text-xs text-muted-foreground">
                {match.played_at && <LocalTime value={match.played_at} lng={lng} />}
              </div>
            </div>
          </div>

          <MatchTeams
            region={match.region}
            teams={[left, 1 - left].map((number) => ({ number, players: team(number) }))}
            viewerNo={viewerNo}
          />
        </div>
      </div>
    </section>
  );
}
