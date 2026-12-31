// What the views of the statistics API and the sign-in service answer. Nothing here depends on the
// site, so that the tests of apps/api can check these against a real database.
import { z } from 'zod';

export const Recent = z.array(z.object({ match_id: z.number(), won: z.boolean().nullable() }));
export type Recent = z.infer<typeof Recent>;

/** One player of the rank list. Place and results are the account's, `classes` come most played first. */
export const LeaderboardRow = z.object({
  region: z.string(),
  nickname: z.string(),
  user_no: z.number(),
  place: z.number(),
  wins: z.number(),
  draws: z.number(),
  losses: z.number(),
  win_rate: z.number().nullable(),
  rating: z.number().nullable(),
  recent: Recent,
  classes: z.array(
    z.object({
      class_id: z.number(),
      skill_branch: z.number(),
      wins: z.number(),
      draws: z.number(),
      losses: z.number(),
      kills: z.number(),
      deaths: z.number(),
      recent: Recent,
    }),
  ),
});
export type LeaderboardRow = z.infer<typeof LeaderboardRow>;

export const PlayerTotals = z.object({
  season: z.string().nullable(),
  nickname: z.string(),
  matches: z.number(),
  wins: z.number(),
  losses: z.number(),
  avg_kills: z.number(),
  avg_deaths: z.number(),
  avg_cc: z.number(),
  avg_damage_done: z.number(),
  avg_damage_taken: z.number(),
  avg_recovery: z.number(),
  last_rating: z.number().nullable(),
});

export const MatchPlayer = z.object({
  match_id: z.number(),
  played_at: z.string().nullable(),
  won: z.boolean().nullable(),
  team: z.number(),
  class_id: z.number(),
  skill_branch: z.number(),
  kills: z.number(),
  deaths: z.number(),
  damage_done: z.number(),
  rating: z.number().nullable(),
  cc_applied: z.number(),
  rating_change: z.number().nullable(),
});
export type PlayerMatch = z.infer<typeof MatchPlayer> & { score?: z.infer<typeof Match> };

export const Match = z.object({
  match_id: z.number(),
  region: z.string(),
  season: z.string().nullable(),
  played_at: z.string().nullable(),
  duration_ms: z.number().nullable(),
  score_team0: z.number(),
  score_team1: z.number(),
});

export const MatchMember = MatchPlayer.extend({
  user_no: z.number(),
  nickname: z.string(),
  damage_taken: z.number(),
  recovery: z.number(),
  character_name: z.string().nullable(),
  guild_name: z.string().nullable(),
});
export type MatchMember = z.infer<typeof MatchMember>;

export const Round = z.object({
  round: z.number(),
  winner_team: z.number().nullable(),
  start_ms: z.number().nullable(),
  end_ms: z.number().nullable(),
});

export const Kill = z.object({
  seq: z.number(),
  round: z.number().nullable(),
  at_ms: z.number(),
  killer: z.string(),
  victim: z.string(),
  killer_team: z.number(),
});

export const ClassStats = z.object({
  class_id: z.number(),
  skill_branch: z.number(),
  pick_rate: z.number(),
  win_rate: z.number().nullable(),
  avg_kills: z.number(),
  avg_deaths: z.number(),
  avg_damage_done: z.number(),
  avg_recovery: z.number(),
});
export type ClassStats = z.infer<typeof ClassStats>;

export const Season = z.object({ season: z.string(), starts_at: z.string(), ends_at: z.string(), type: z.string() });

export const Link = z.object({
  userId: z.string(),
  name: z.string(),
  /** The Discord login; null for those who have not signed in since it started being kept. */
  username: z.string().nullable(),
  image: z.string().nullable(),
  discordId: z.string(),
  region: z.string(),
  userNo: z.string(),
  nickname: z.string(),
  verified: z.boolean(),
});

export const Me = z.object({
  user: z.object({ name: z.string(), image: z.string().nullable() }),
  admin: z.boolean(),
  links: z.array(Link),
});

/** What the admin API of the sign-in service says about seasons. */
export const AdminSeasons = z.object({
  seasons: z.array(
    z.object({
      id: z.number(),
      region: z.string(),
      name: z.string(),
      type: z.string(),
      startsAt: z.string(),
      endsAt: z.string(),
    }),
  ),
  regions: z.array(z.string()),
  types: z.array(z.string()),
});
