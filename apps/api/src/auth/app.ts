// HTTP routes: Better Auth's own under /api/auth, and the player links. Everything that changes data
// goes through here; statistics are served read-only by PostgREST.
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { cors } from 'hono/cors';
import { createMiddleware } from 'hono/factory';
import { routePath } from 'hono/route';
import type pg from 'pg';
import type { AuthConfig } from './config.ts';
import { mapRoutes } from '../map/routes.ts';
import { loadCatalog } from '../umaru/catalog.ts';
import { umaruRoutes } from '../umaru/routes.ts';
import { snapshots } from '../umaru/store.ts';
import { adminLinkRoutes, hiddenInDiscord, hideInDiscord, linksOf, myLinkRoutes } from './links.ts';
import { bodyOf } from '../http.ts';
import { report } from '../report.ts';
import { seasonRoutes } from './seasons.ts';
import { permissionsOf, type Permission } from './permissions.ts';
import { myReplayRoutes, replayFileRoutes } from './replay-files.ts';
import { replayRoutes } from './replays.ts';
import { roleRoutes, userRoutes } from './roles.ts';

export interface SessionAuth {
  handler(request: Request): Promise<Response>;
  api: {
    getSession(input: {
      headers: Headers;
    }): Promise<{ user: { id: string; name: string; image?: string | null } } | null>;
  };
}

type Env = {
  Variables: {
    user: { id: string; name: string; image?: string | null };
    permissions: Permission[];
    discordId: string;
  };
};

/** What the parts of the admin API ask for; a part that is not here is closed to everybody. */
const ADMIN_AREAS: Record<string, Permission> = {
  links: 'links.manage',
  seasons: 'seasons.manage',
  roles: 'roles.manage',
  users: 'roles.manage',
  replays: 'replays.queue',
};

export function createApp(config: AuthConfig, pool: pg.Pool, auth: SessionAuth, catalog = loadCatalog) {
  const app = new Hono<Env>();

  app.onError((error, c) => {
    if (error instanceof HTTPException) return error.getResponse();
    // By the route and not the address, which has the ids of people.
    void report(`API ${c.req.method} ${routePath(c)}`, error);
    return c.text('Internal Server Error', 500);
  });
  app.get('/health', (c) => c.text('ok'));
  app.use(
    '/api/*',
    cors({ origin: config.frontUrl, credentials: true, allowMethods: ['GET', 'POST', 'PUT', 'DELETE'] }),
  );
  const permissions = (userId: string) => permissionsOf(pool, config.admins, userId);
  app.route(
    '/api/maps',
    mapRoutes(pool, config.frontUrl, {
      userOf: async (headers) => (await auth.api.getSession({ headers }))?.user ?? null,
      hasExtraSpace: async (userId) => (await permissions(userId)).includes('maps.extra'),
    }),
  );
  app.on(['GET', 'POST'], '/api/auth/*', (c) => auth.handler(c.req.raw));
  app.route(
    '/api/replays',
    replayFileRoutes(pool, config.replayKeepMs, async (headers) => {
      return (await auth.api.getSession({ headers }))?.user.id ?? null;
    }),
  );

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
    c.set('discordId', rows[0]?.accountId ?? '');
    c.set('permissions', await permissions(session.user.id));
    await next();
  });
  const adminOnly = createMiddleware<Env>(async (c, next) => {
    const needed = ADMIN_AREAS[c.req.path.split('/')[3] ?? ''];
    if (!needed || !c.get('permissions').includes(needed)) return c.json({ error: 'not allowed' }, 403);
    await next();
  });
  app.use('/api/me/*', signedIn);
  app.use('/api/admin/*', signedIn, adminOnly);

  app.get('/api/me', signedIn, async (c) => {
    const { id, name, image } = c.get('user');
    const user = { id, name, image: image ?? null };
    const [links, hidden] = await Promise.all([linksOf(pool, id), hiddenInDiscord(pool, id)]);
    return c.json({ user, permissions: c.get('permissions'), links, hideInDiscord: hidden });
  });

  app.put('/api/me/discord', async (c) => {
    const { hidden } = await bodyOf(c.req.raw);
    if (typeof hidden !== 'boolean') return c.json({ error: 'hidden is required' }, 400);
    await hideInDiscord(pool, c.get('user').id, hidden);
    return c.body(null, 204);
  });

  app.route('/api/me/links', myLinkRoutes(pool));
  app.route('/api/admin/links', adminLinkRoutes(pool));
  app.route('/api/admin/seasons', seasonRoutes(pool));
  app.route('/api/admin/roles', roleRoutes(pool));
  app.route('/api/admin/users', userRoutes(pool));
  app.route('/api/admin/replays', replayRoutes(pool));
  app.route('/api/me/replays', myReplayRoutes(pool));
  app.route('/api/me/umaru', umaruRoutes(pool, catalog));
  app.get('/api/umaru/items', async (c) => c.json(await catalog()));
  app.get('/api/umaru/market', async (c) => c.json(await snapshots(pool)));

  return app;
}
