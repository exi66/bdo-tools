import { eq, request } from './request';
import { Season } from './schemas';

export async function getSeasons(region: string) {
  return (await request(Season, 'seasons', { region: eq(region), order: 'starts_at.desc' })).rows;
}

type Season = { starts_at: string; ends_at: string };

export function runningSeason<T extends Season>(seasons: T[], now = Date.now()): T | undefined {
  return seasons.find((s) => Date.parse(s.starts_at) <= now && now < Date.parse(s.ends_at));
}

export function finishedSeasons<T extends Season>(seasons: T[], now = Date.now()): T[] {
  return seasons.filter((s) => Date.parse(s.ends_at) <= now);
}
