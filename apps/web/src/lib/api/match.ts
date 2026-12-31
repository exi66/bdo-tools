import { eq, request } from './request';
import { Kill, Match, MatchMember, Round } from './schemas';

export type MatchData = NonNullable<Awaited<ReturnType<typeof getMatch>>>;

export async function getMatch(matchId: string) {
  const id = { match_id: eq(matchId) };
  const [matches, players, rounds, kills] = await Promise.all([
    request(Match, 'matches', id),
    request(MatchMember, 'match_players', { ...id, order: 'team.asc,kills.desc' }),
    request(Round, 'rounds', { ...id, order: 'round.asc' }),
    request(Kill, 'kills', { ...id, order: 'seq.asc' }),
  ]);
  const match = matches.rows[0];
  return match && { match, players: players.rows, rounds: rounds.rows, kills: kills.rows };
}
