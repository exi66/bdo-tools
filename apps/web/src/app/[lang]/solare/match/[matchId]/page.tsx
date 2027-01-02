import { ladderPath, playerPath } from '@/lib/region';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { Crumbs } from '@/components/crumbs';
import { ReplayFile } from '@/components/match/file';
import { MatchLog } from '@/components/match/log';
import { ReplayPlayer } from '@/components/match/player';
import { ReplayQueue } from '@/components/match/queue';
import { MatchSummary } from '@/components/match/summary';
import { getMatch } from '@/lib/api';
import { env, getTranslation } from '@/lib/server';

type Props = {
  params: Promise<{ matchId: string }>;
  /** `player` is whose eyes the match is seen with: their team goes left, as in the game. */
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const load = cache(async (matchId: string) => {
  if (!/^[1-9]\d{0,15}$/.test(matchId)) notFound();
  return (await getMatch(matchId)) ?? notFound();
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { matchId } = await params;
  const { match, players } = await load(matchId);
  const { t } = await getTranslation();
  const names = (team: number) =>
    players
      .filter((p) => p.team === team)
      .map((p) => p.nickname)
      .join(', ');
  const score = `${match.score_team0}:${match.score_team1}`;
  const title = `${t('match.title')} #${matchId} ${score} (${match.region}) | ${t('nav.solare')}`;
  const description = `${names(0)} — ${names(1)}`;
  return { title, description, openGraph: { title, description, siteName: 'bdo.exi.moe' } };
}

export default async function MatchPage({ params, searchParams }: Props) {
  const { matchId } = await params;
  const data = await load(matchId);
  const { match, players, rounds, kills } = data;
  const { player } = await searchParams;
  const { t } = await getTranslation();

  const viewer = players.find((p) => String(p.user_no) === player);
  const winner = match.score_team0 === match.score_team1 ? null : match.score_team0 > match.score_team1 ? 0 : 1;
  const left = viewer?.team ?? winner ?? 0;
  // Without the times of a round there is nothing to play.
  const timed = rounds.some((r) => r.start_ms !== null && r.end_ms !== null);

  return (
    <>
      {/* What can be done with the match's file is across from where one is. */}
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <Crumbs
          items={[
            { label: t('nav.leaderboard'), href: ladderPath(match.region) },
            ...(viewer ? [{ label: viewer.nickname, href: playerPath(match.region, viewer.user_no) }] : []),
            { label: `${t('match.title')} #${matchId}` },
          ]}
        />
        <ReplayFile matchId={match.match_id} />
      </div>
      <MatchSummary data={data} left={left} viewerNo={viewer?.user_no} />
      {match.has_track && match.arena_x !== null && match.arena_z !== null && timed && (
        <ReplayPlayer
          apiUrl={env().apiUrl}
          matchId={match.match_id}
          arena={{ x: match.arena_x, z: match.arena_z }}
          players={players.map((p) => ({
            user_no: p.user_no,
            nickname: p.nickname,
            team: p.team,
            class_id: p.class_id,
            skill_branch: p.skill_branch,
          }))}
          rounds={rounds}
          kills={kills}
          left={left}
        />
      )}
      {!match.has_track && timed && <ReplayQueue matchId={match.match_id} />}
      {rounds.length > 0 && <MatchLog rounds={rounds} kills={kills} left={left} />}
    </>
  );
}
