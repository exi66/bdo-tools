// The maps of a user; their objects are in objects.ts, the live connection in live.ts.
import { Hono } from 'hono';
import type pg from 'pg';
import { bodyOf } from '../http.ts';
import { createHub } from './hub.ts';
import { liveRoutes } from './live.ts';
import { MAP, mapAccess, missing, OBJECTS, usedBytes, type MapEnv, type User } from './model.ts';
import { objectRoutes } from './objects.ts';

const MAPS_PER_USER = 10;
const SPACE = 50 * 1024 * 1024;
const EXTRA_SPACE = 10 * SPACE;

const randomId = () => {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  return [...crypto.getRandomValues(new Uint8Array(15))].map((byte) => alphabet[byte % 36]).join('');
};

interface Access {
  userOf: (headers: Headers) => Promise<User | null>;
  /** Whether the user has the right to more space than everybody. */
  hasExtraSpace: (userId: string) => Promise<boolean>;
}

export function mapRoutes(pool: pg.Pool, frontUrl: string, { userOf, hasExtraSpace }: Access) {
  const hub = createHub();
  const spaceOf = async (userId: string) => ((await hasExtraSpace(userId)) ? EXTRA_SPACE : SPACE);
  const routes = new Hono<MapEnv>();

  routes.use('*', async (c, next) => {
    // The session is a cookie, so a change must come from our own site and not from any page the user opens.
    const changes = c.req.method !== 'GET' && c.req.method !== 'HEAD';
    if (changes && c.req.header('origin') !== frontUrl) return c.json({ error: 'wrong origin' }, 403);
    const user = await userOf(c.req.raw.headers);
    if (changes && !user) return c.json({ error: 'not signed in' }, 401);
    c.set('user', user);
    await next();
  });

  const { find, readable, owned } = mapAccess(pool);

  routes.get('/', async (c) => {
    const user = c.get('user');
    if (!user) return c.json({ error: 'not signed in' }, 401);
    return c.json({
      maps: (await pool.query(`${MAP} where owner = $1 order by created_at`, [user.id])).rows,
      used: await usedBytes(pool, user.id),
      limit: await spaceOf(user.id),
    });
  });

  routes.post('/', async (c) => {
    const user = c.get('user')!;
    const body = await bodyOf(c.req.raw);
    const title = typeof body.title === 'string' ? body.title : '';
    if (title.length > 100) return c.json({ error: 'the title is too long' }, 400);
    const { rows } = await pool.query('select count(*)::int as maps from maps.map where owner = $1', [user.id]);
    if (rows[0].maps >= MAPS_PER_USER) return c.json({ error: 'limit' }, 409);
    const id = randomId();
    await pool.query('insert into maps.map (id, owner, title) values ($1, $2, $3)', [id, user.id, title]);
    return c.json({ id }, 201);
  });

  routes.get('/:mapId', async (c) => {
    const map = await readable(c);
    if (!map) return missing(c);
    const { rows } = await pool.query(`${OBJECTS} where o.map_id = $1 order by o.seq`, [map.id]);
    return c.json({ ...map, objects: rows });
  });

  // The title, the visibility or both.
  routes.put('/:mapId', async (c) => {
    const map = await owned(c);
    if (!map) return missing(c);
    const { title, visibility } = await bodyOf(c.req.raw);
    if (title !== undefined && (typeof title !== 'string' || title.length > 100))
      return c.json({ error: 'a bad title' }, 400);
    if (visibility !== undefined && visibility !== 'private' && visibility !== 'link')
      return c.json({ error: 'a bad visibility' }, 400);
    await pool.query(
      `update maps.map set title = coalesce($2, title), visibility = coalesce($3, visibility), updated_at = now()
       where id = $1`,
      [map.id, title ?? null, visibility ?? null],
    );
    const saved = (await find(map.id))!;
    if (saved.visibility === 'private') hub.drop(map.id, true);
    hub.send(map.id, 'map', saved);
    return c.json(saved);
  });

  routes.delete('/:mapId', async (c) => {
    const map = await owned(c);
    if (!map) return missing(c);
    await pool.query('delete from maps.map where id = $1', [map.id]);
    hub.drop(map.id, false);
    return c.body(null, 204);
  });

  // The guard above holds for these too.
  routes.route('/', objectRoutes(pool, hub, spaceOf));
  routes.route('/', liveRoutes(pool, hub, frontUrl));

  return routes;
}
