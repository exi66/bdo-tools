import { Hono } from 'hono';
import type pg from 'pg';
import { bodyOf } from '../http.ts';
import type { CatalogItem } from './catalog.ts';
import { parseItems, save, settings, type Settings } from './store.ts';

/** The notifications of the signed-in user. The caller has checked the session and set `discordId`. */
export function umaruRoutes(pool: pg.Pool, catalog: () => Promise<CatalogItem[]>) {
  const routes = new Hono<{ Variables: { discordId: string } }>();

  routes.get('/', async (c) => c.json(await settings(pool, c.get('discordId'))));

  // Any of notifyCoupons, notifyQueue and items.
  routes.put('/', async (c) => {
    const body = await bodyOf(c.req.raw);
    const patch: Partial<Settings> = {};
    for (const key of ['notifyCoupons', 'notifyQueue'] as const) {
      if (!(key in body)) continue;
      if (typeof body[key] !== 'boolean') return c.json({ error: `${key} must be boolean` }, 400);
      patch[key] = body[key];
    }
    if ('items' in body) {
      const items = parseItems(body.items);
      if (!items) return c.json({ error: 'invalid items' }, 400);
      const known = new Set((await catalog()).map((item) => `${item.id}-${item.lvl}`));
      if (items.some((item) => !known.has(`${item.id}-${item.lvl}`))) return c.json({ error: 'unknown item' }, 400);
      patch.items = items;
    }
    await save(pool, c.get('discordId'), patch);
    return c.json(await settings(pool, c.get('discordId')));
  });

  return routes;
}
