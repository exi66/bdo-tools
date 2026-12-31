import { eq, request } from './request';
import { ClassStats } from './schemas';

/** Without those who played with no stance chosen: that is not a way of playing a class. */
export async function getClassStats(region: string, season: string | null) {
  const query = {
    region: eq(region),
    season: season === null ? 'is.null' : eq(season),
    order: 'pick_rate.desc',
    skill_branch: 'neq.0',
  };
  return (await request(ClassStats, 'class_stats', query)).rows;
}
