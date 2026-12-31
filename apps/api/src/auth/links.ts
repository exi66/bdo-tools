// Who plays as whom: a user's claims of players, and an admin's confirmation of them.
import { Hono } from 'hono';
import type pg from 'pg';
import { bodyOf } from '../http.ts';

const LINKS = `
  select l.user_id as "userId", u.name, u.username, u.image, a."accountId" as "discordId", r.code as region, p.user_no::text as "userNo", p.nickname,
         l.verified_at is not null as verified, l.created_at as "createdAt"
  from auth.link l
  join auth."user" u on u.id = l.user_id
  join auth.account a on a."userId" = u.id and a."providerId" = 'discord'
  join private.region r on r.id = l.region_id
  join private.player p on p.id = l.player_id`;

export const linksOf = async (pool: pg.Pool, userId: string) =>
  (await pool.query(`${LINKS} where l.user_id = $1 order by r.code`, [userId])).rows;

/** Whether the user asked the bot not to name their player to others. */
export const hiddenInDiscord = async (pool: pg.Pool, userId: string): Promise<boolean> =>
  Boolean((await pool.query('select from auth.discord_hidden where user_id = $1', [userId])).rowCount);

export async function hideInDiscord(pool: pg.Pool, userId: string, hidden: boolean) {
  await pool.query(
    hidden
      ? 'insert into auth.discord_hidden (user_id) values ($1) on conflict do nothing'
      : 'delete from auth.discord_hidden where user_id = $1',
    [userId],
  );
}

/** False when there was no such link. */
async function remove(pool: pg.Pool, userId: string, region: string): Promise<boolean> {
  const result = await pool.query(
    `delete from auth.link l using private.region r where r.id = l.region_id and l.user_id = $1 and r.code = $2`,
    [userId, region],
  );
  return Boolean(result.rowCount);
}

/** The signed-in user's own claims. The caller has checked the session and set `user`. */
export function myLinkRoutes(pool: pg.Pool) {
  const routes = new Hono<{ Variables: { user: { id: string } } }>();

  // Claims a player in a region, or replaces the claim. A changed claim has to be confirmed again.
  routes.put('/:region', async (c) => {
    const userNo = String((await bodyOf(c.req.raw)).userNo ?? '');
    if (!/^[1-9]\d{0,17}$/.test(userNo)) return c.json({ error: 'userNo is required' }, 400);
    const { rows } = await pool.query(
      `select p.id, p.region_id, exists (
         select from auth.link l where l.player_id = p.id and l.verified_at is not null and l.user_id <> $3) as taken
       from private.player p join private.region r on r.id = p.region_id
       where r.code = $1 and p.user_no = $2`,
      [c.req.param('region'), userNo, c.get('user').id],
    );
    const player = rows[0];
    if (!player) return c.json({ error: 'no such player' }, 404);
    if (player.taken) return c.json({ error: 'this player is linked to another user' }, 409);
    await pool.query(
      `insert into auth.link as l (user_id, region_id, player_id) values ($1, $2, $3)
       on conflict (user_id, region_id) do update
       set player_id = excluded.player_id, created_at = now(), verified_at = null
       where l.player_id <> excluded.player_id`,
      [c.get('user').id, player.region_id, player.id],
    );
    return c.body(null, 204);
  });

  routes.delete('/:region', async (c) =>
    (await remove(pool, c.get('user').id, c.req.param('region')))
      ? c.body(null, 204)
      : c.json({ error: 'no such link' }, 404),
  );

  return routes;
}

export function adminLinkRoutes(pool: pg.Pool) {
  const routes = new Hono();

  // Claims waiting for confirmation; ?verified=true lists the confirmed ones, newest first.
  // ?region=&userNo= lists everything about one player.
  routes.get('/', async (c) => {
    const { region, userNo, verified } = c.req.query();
    const { rows } =
      region && userNo
        ? await pool.query(`${LINKS} where r.code = $1 and p.user_no::text = $2 order by l.verified_at, l.created_at`, [
            region,
            userNo,
          ])
        : await pool.query(
            `${LINKS} where (l.verified_at is not null) = $1
             order by l.verified_at desc, l.created_at limit 200`,
            [verified === 'true'],
          );
    return c.json({ links: rows });
  });

  routes.post('/:userId/:region/verify', async (c) => {
    try {
      const result = await pool.query(
        `update auth.link l set verified_at = now() from private.region r
         where r.id = l.region_id and l.user_id = $1 and r.code = $2`,
        [c.req.param('userId'), c.req.param('region')],
      );
      return result.rowCount ? c.body(null, 204) : c.json({ error: 'no such link' }, 404);
    } catch (error) {
      if ((error as { code?: string }).code !== '23505') throw error;
      return c.json({ error: 'this player is linked to another user' }, 409);
    }
  });

  // Rejects a claim or withdraws a confirmed link.
  routes.delete('/:userId/:region', async (c) =>
    (await remove(pool, c.req.param('userId'), c.req.param('region')))
      ? c.body(null, 204)
      : c.json({ error: 'no such link' }, 404),
  );

  return routes;
}
