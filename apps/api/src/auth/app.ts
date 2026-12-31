// HTTP routes: Better Auth's own under /api/auth, and the player links. Everything that changes data
// goes through here; statistics are served read-only by PostgREST.
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { createMiddleware } from 'hono/factory';
import type pg from 'pg';
import type { AuthConfig } from './config.ts';
import { seasonRoutes } from './seasons.ts';

export interface SessionAuth {
  handler(request: Request): Promise<Response>;
  api: {
    getSession(input: {
      headers: Headers;
    }): Promise<{ user: { id: string; name: string; image?: string | null } } | null>;
  };
}

type Env = { Variables: { user: { id: string; name: string; image?: string | null }; admin: boolean } };

const LINKS = `
  select l.user_id as "userId", u.name, u.username, u.image, a."accountId" as "discordId", r.code as region, p.user_no::text as "userNo", p.nickname,
         l.verified_at is not null as verified, l.created_at as "createdAt"
  from auth.link l
  join auth."user" u on u.id = l.user_id
  join auth.account a on a."userId" = u.id and a."providerId" = 'discord'
  join private.region r on r.id = l.region_id
  join private.player p on p.id = l.player_id`;

export function createApp(config: AuthConfig, pool: pg.Pool, auth: SessionAuth) {
  const app = new Hono<Env>();

  app.get('/health', (c) => c.text('ok'));
  app.use(
    '/api/*',
    cors({ origin: config.frontUrl, credentials: true, allowMethods: ['GET', 'POST', 'PUT', 'DELETE'] }),
  );
  app.on(['GET', 'POST'], '/api/auth/*', (c) => auth.handler(c.req.raw));

  const signedIn = createMiddleware<Env>(async (c, next) => {
    // The session is a cookie, so a change must come from our own site and not from any page the user opens.
    if (c.req.method !== 'GET' && c.req.header('origin') !== config.frontUrl)
      return c.json({ error: 'wrong origin' }, 403);
    const session = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!session) return c.json({ error: 'not signed in' }, 401);
    const { rows } = await pool.query(
      `select "accountId" from auth.account where "userId" = $1 and "providerId" = 'discord'`,
      [session.user.id],
    );
    c.set('user', session.user);
    c.set(
      'admin',
      rows.some((r) => config.admins.has(r.accountId)),
    );
    await next();
  });
  const adminOnly = createMiddleware<Env>(async (c, next) => {
    if (!c.get('admin')) return c.json({ error: 'not allowed' }, 403);
    await next();
  });
  app.use('/api/me/*', signedIn);
  app.use('/api/admin/*', signedIn, adminOnly);

  app.get('/api/me', signedIn, async (c) => {
    const { id, name, image } = c.get('user');
    const { rows } = await pool.query(`${LINKS} where l.user_id = $1 order by r.code`, [id]);
    return c.json({ user: { id, name, image: image ?? null }, admin: c.get('admin'), links: rows });
  });

  // Claims a player in a region, or replaces the claim. A changed claim has to be confirmed again.
  app.put('/api/me/links/:region', async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    const userNo = String((body as { userNo?: unknown } | null)?.userNo ?? '');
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

  const remove = async (userId: string, region: string) => {
    const result = await pool.query(
      `delete from auth.link l using private.region r where r.id = l.region_id and l.user_id = $1 and r.code = $2`,
      [userId, region],
    );
    return Boolean(result.rowCount);
  };

  app.delete('/api/me/links/:region', async (c) =>
    (await remove(c.get('user').id, c.req.param('region')))
      ? c.body(null, 204)
      : c.json({ error: 'no such link' }, 404),
  );

  app.route('/api/admin/seasons', seasonRoutes(pool));

  // Claims waiting for confirmation; ?verified=true lists the confirmed ones, newest first.
  // ?region=&userNo= lists everything about one player.
  app.get('/api/admin/links', async (c) => {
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

  app.post('/api/admin/links/:userId/:region/verify', async (c) => {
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
  app.delete('/api/admin/links/:userId/:region', async (c) =>
    (await remove(c.req.param('userId'), c.req.param('region')))
      ? c.body(null, 204)
      : c.json({ error: 'no such link' }, 404),
  );

  return app;
}
