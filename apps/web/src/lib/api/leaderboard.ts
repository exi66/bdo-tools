import { eq, request } from './request';
import { LeaderboardRow } from './schemas';

export const PAGE_SIZE = 100;

/** Without `season` it is the live list, with one it is the list that season ended with. */
export type LeaderboardFilter = { region: string; classIds: number[]; search?: string; season?: string };

export function getLeaderboard(filter: LeaderboardFilter, offset = 0) {
  return request(
    LeaderboardRow,
    'leaderboard',
    {
      region: eq(filter.region),
      ...(filter.season ? { season: eq(filter.season), current: 'is.false' } : { current: 'is.true' }),
      ...(filter.classIds.length > 0 && { class_ids: `ov.{${filter.classIds.join(',')}}` }),
      ...(filter.search && { nickname: `ilike.*${filter.search.replace(/[*%]/g, '')}*` }),
      order: 'place.asc,user_no.asc',
      limit: String(PAGE_SIZE),
      offset: String(offset),
    },
    { Prefer: 'count=exact' },
  );
}
