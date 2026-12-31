// What the bot's /solare says about a player: who they are and how they are doing.
import type pg from 'pg';

export type Player = { region: string; userNo: string; nickname: string };

export type ClassRow = {
  class_id: number;
  skill_branch: number;
  wins: number;
  draws: number;
  losses: number;
  kills: number;
  deaths: number;
};

export type Card = {
  season: string | null;
  /** Null for a player who is not in the rank list now. */
  place: number | null;
  wins: number;
  draws: number;
  losses: number;
  rating: number | null;
  classes: ClassRow[];
};

/**
 * The players a Discord user is confirmed to be, one per region. Unless it is the user who asks,
 * nothing is told about those who chose to be hidden.
 */
export const playersOfDiscord = async (pool: pg.Pool, discordId: string, own: boolean): Promise<Player[]> =>
  (
    await pool.query(
      `select r.code as region, p.user_no::text as "userNo", p.nickname
       from auth.account a
       join auth.link l on l.user_id = a."userId" and l.verified_at is not null
       join private.region r on r.id = l.region_id
       join private.player p on p.id = l.player_id
       where a."providerId" = 'discord' and a."accountId" = $1
         and ($2 or not exists (select from auth.discord_hidden h where h.user_id = a."userId"))
       order by r.code`,
      [discordId, own],
    )
  ).rows;

/** A family name is one player in a region; the case does not matter. */
export const playersNamed = async (pool: pg.Pool, family: string): Promise<Player[]> =>
  (
    await pool.query(
      `select r.code as region, p.user_no::text as "userNo", p.nickname
       from private.player p join private.region r on r.id = p.region_id
       where lower(p.nickname) = lower($1)
       order by r.code`,
      [family],
    )
  ).rows;

/** The line of the live ladder; else what the collected matches say; null when there is neither. */
export async function cardOf(pool: pg.Pool, { region, userNo }: Player): Promise<Card | null> {
  const ladder = await pool.query(
    `select season, place, wins, draws, losses, rating, classes
     from api.leaderboard where region = $1 and user_no = $2 and current`,
    [region, userNo],
  );
  if (ladder.rows[0]) return ladder.rows[0];
  const collected = await pool.query(
    `select season, null as place, wins::int, (matches - wins - losses)::int as draws, losses::int,
            last_rating as rating, '[]'::jsonb as classes
     from api.players where region = $1 and user_no = $2
     order by last_played_at desc nulls last limit 1`,
    [region, userNo],
  );
  return collected.rows[0] ?? null;
}
