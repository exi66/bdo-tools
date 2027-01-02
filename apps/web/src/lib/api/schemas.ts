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

/** A row with the season it is of: every season has its own list, and one of them is the current. */
export const LeaderboardStanding = LeaderboardRow.extend({ season: z.string().nullable(), current: z.boolean() });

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
  damage_taken: z.number(),
  recovery: z.number(),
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
  /** The centre of the arena in game coordinates. */
  arena_x: z.number().nullable(),
  arena_z: z.number().nullable(),
  has_track: z.boolean(),
});

const Series = z.array(z.number());

/** Where everyone was and what they had, every `step` ms; each value is the difference from the one before. */
export const MatchTrack = z.object({
  match_id: z.number(),
  data: z.object({
    step: z.number(),
    players: z.array(
      z.object({
        userNo: z.number(),
        x: Series,
        y: Series,
        z: Series,
        hp: Series,
        mp: Series,
        sp: Series,
        maxHp: z.number(),
        maxMp: z.number(),
        maxSp: z.number(),
        /** `[at, skill id, level]` */
        skills: z.array(z.tuple([z.number(), z.number(), z.number()])),
      }),
    ),
  }),
});
export type MatchTrack = z.infer<typeof MatchTrack>;

export const MatchMember = MatchPlayer.extend({
  user_no: z.number(),
  nickname: z.string(),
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
  picks: z.number(),
  pick_rate: z.number(),
  win_rate: z.number().nullable(),
  avg_kills: z.number(),
  avg_deaths: z.number(),
  avg_damage_done: z.number(),
  avg_damage_taken: z.number(),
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

/** What a user may do: the slugs of apps/api/src/auth/permissions.ts. */
export const Permission = z.enum([
  'maps.extra',
  'links.manage',
  'seasons.manage',
  'roles.manage',
  'umaru.say',
  'replays.queue',
]);

/** What the sign-in service says of the replay of a match to those who may queue it. */
export const ReplayJob = z.object({
  state: z.enum(['none', 'queued', 'done', 'failed', 'expired', 'unavailable']),
  /** The match was in the queue before it was asked for. */
  already: z.boolean().optional(),
});
export type ReplayJob = z.infer<typeof ReplayJob>;

export const Me = z.object({
  user: z.object({ id: z.string(), name: z.string(), image: z.string().nullable() }),
  permissions: z.array(Permission),
  links: z.array(Link),
  /** The bot does not name the user's player to others. */
  hideInDiscord: z.boolean(),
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

/** Notifications of Umaru, from the sign-in service. */
export const UmaruSettings = z.object({
  notifyCoupons: z.boolean(),
  notifyQueue: z.boolean(),
  items: z.array(z.object({ id: z.number(), lvl: z.number() })),
});

export const UmaruCatalog = z.array(
  z.object({ id: z.number(), lvl: z.number(), name: z.string(), icon: z.string(), grade: z.number() }),
);

/** What the bot saw last; null until it has looked. */
export const UmaruMarket = z.object({
  coupons: z.object({ updatedAt: z.string(), data: z.array(z.string()) }).nullable(),
  queue: z
    .object({
      updatedAt: z.string(),
      data: z.array(
        z.object({ key: z.string(), lvl: z.number(), name: z.string(), price: z.number(), time: z.number() }),
      ),
    })
    .nullable(),
});

export const AdminRoles = z.object({
  permissions: z.array(Permission),
  roles: z.array(z.object({ slug: z.string(), name: z.string(), permissions: z.array(Permission) })),
});

export const AdminUsers = z.object({
  users: z.array(
    z.object({
      userId: z.string(),
      name: z.string(),
      username: z.string().nullable(),
      image: z.string().nullable(),
      roles: z.array(z.string()),
    }),
  ),
});

/** A guild that holds nodes or castles; `territories` are the game's region keys of the castles. */
export const GuildHolding = z.object({
  region: z.string(),
  name: z.string(),
  master: z.string(),
  members: z.number(),
  nodes: z.number(),
  territories: z.array(z.number()),
  fetched_at: z.string(),
});
export type GuildHolding = z.infer<typeof GuildHolding>;

/** The replay file of a match as the sign-in service has it. */
export const ReplayFile = z.object({
  /** Whether there is anything to download: kept here, or still at the game's CDN. */
  available: z.boolean(),
  saved: z.boolean(),
  favorite: z.boolean(),
  /** When the file may be removed; null once somebody keeps it. */
  until: z.string().nullable(),
});

export const FavoriteReplays = z.object({
  limit: z.number(),
  replays: z.array(
    z.object({
      matchId: z.number(),
      region: z.string(),
      playedAt: z.string().nullable(),
      scoreTeam0: z.number(),
      scoreTeam1: z.number(),
    }),
  ),
});
