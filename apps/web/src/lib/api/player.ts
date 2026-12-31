import { eq, request } from './request';
import { LeaderboardRow, Match, MatchPlayer, PlayerTotals } from './schemas';

export async function getPlayer(region: string, userNo: string) {
  const who = { region: eq(region), user_no: eq(userNo) };
  const [standings, totals, matches] = await Promise.all([
    request(LeaderboardRow, 'leaderboard', { ...who, current: 'is.true' }),
    request(PlayerTotals, 'players', { ...who, order: 'last_played_at.desc.nullslast' }),
    request(MatchPlayer, 'match_players', { ...who, order: 'played_at.desc.nullslast', limit: '20' }),
  ]);
  const ids = matches.rows.map((m) => m.match_id);
  const scores = ids.length ? (await request(Match, 'matches', { match_id: `in.(${ids.join(',')})` })).rows : [];
  return {
    nickname: standings.rows[0]?.nickname ?? totals.rows[0]?.nickname,
    /** Null when the player is not on the rank list now. */
    standing: standings.rows[0] ?? null,
    totals: totals.rows,
    matches: matches.rows.map((m) => ({ ...m, score: scores.find((s) => s.match_id === m.match_id) })),
  };
}
