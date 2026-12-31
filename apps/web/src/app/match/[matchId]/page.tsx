import { SwordIcon } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { Crumbs } from '@/components/crumbs';
import { LocalTime } from '@/components/local-time';
import { MatchTeams } from '@/components/match-teams';
import { bodyClass, Panel } from '@/components/panel';
import { ResultMark } from '@/components/result-mark';
import { getMatch } from '@/lib/api';
import { getTranslation } from '@/lib/server';
import { cn } from '@/lib/utils';

type Props = {
  params: Promise<{ matchId: string }>;
  /** `player` is whose eyes the match is seen with: their team goes left, as in the game. */
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const load = cache(async (matchId: string) => {
  if (!/^[1-9]\d{0,15}$/.test(matchId)) notFound();
  return (await getMatch(matchId)) ?? notFound();
});

// Time, who, whom: the two names meet in the middle.
const LOG_COLUMNS = 'grid-cols-[3.5rem_1fr_1rem_1fr]';

const clock = (ms: number) => {
  const seconds = Math.floor(ms / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { matchId } = await params;
  const { match, players } = await load(matchId);
  const { t } = await getTranslation();
  const names = (team: number) =>
    players
      .filter((p) => p.team === team)
      .map((p) => p.nickname)
      .join(', ');
  const title = `${t('match.title')} ${match.score_team0}:${match.score_team1} (${match.region})`;
  const description = `${names(0)} — ${names(1)}`;
  return { title, description, openGraph: { title, description, siteName: 'bdo-solare' } };
}

export default async function MatchPage({ params, searchParams }: Props) {
  const { matchId } = await params;
  const { match, players, rounds, kills } = await load(matchId);
  const { player } = await searchParams;
  const { lng, t } = await getTranslation();

  const viewer = players.find((p) => String(p.user_no) === player);
  const winner = match.score_team0 === match.score_team1 ? null : match.score_team0 > match.score_team1 ? 0 : 1;
  const left = viewer?.team ?? winner ?? 0;
  const sides = [left, 1 - left];
  const team = (number: number) => players.filter((p) => p.team === number);
  const side = (teamNumber: number) => (teamNumber === left ? 0 : 1);
  const result = winner === null ? 'stats.draw' : winner === left ? 'stats.win' : 'stats.loss';
  // Without a viewer, or when theirs is unknown, nobody else's stands in: each player has their own.
  const change = viewer
    ? viewer.rating_change
    : (team(left).find((p) => p.rating_change !== null)?.rating_change ?? null);

  return (
    <>
      <Crumbs
        items={[
          { label: t('nav.leaderboard'), href: '/' },
          ...(viewer ? [{ label: viewer.nickname, href: `/player/${match.region}/${viewer.user_no}` }] : []),
          { label: t('match.title') },
        ]}
      />
      <section className="flex flex-col gap-2">
        <h2 className="font-medium">{t('titles.summary')}</h2>
        <div className="text-card-foreground sm:overflow-x-auto sm:border sm:bg-card">
          <div className="max-sm:flex max-sm:flex-col max-sm:gap-2 sm:min-w-176">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-muted px-3 py-3 max-sm:border sm:gap-4 sm:px-4">
              <div className={cn('text-xl font-bold', winner !== null && (winner === left ? 'text-win' : 'text-loss'))}>
                {t(result)}
                {change !== null && ` (${change > 0 ? '+' : ''}${change})`}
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
              teams={sides.map((number) => ({ number, players: team(number) }))}
              viewerNo={viewer?.user_no}
            />
          </div>
        </div>
      </section>
      {rounds.length > 0 && (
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
                  <div key={k.seq} className={bodyClass(LOG_COLUMNS)}>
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
      )}
    </>
  );
}
