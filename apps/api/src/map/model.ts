// What the routes of maps share: the queries, the limits and who may see or change a map.
import type { Context } from 'hono';
import type pg from 'pg';

export type User = { id: string; name: string };
export type MapEnv = { Variables: { user: User | null } };
export type MapRow = { id: string; owner: string; title: string; visibility: 'private' | 'link'; updated: string };

const MAP_ID = /^[a-z0-9]{15}$/;

/** A time as text that sorts: clients tell a late event from a new one by it. */
const stamp = (column: string) => `to_char(${column} at time zone 'UTC', 'YYYY-MM-DD HH24:MI:SS.US')`;

export const MAP = `select id, owner, title, visibility, ${stamp('updated_at')} as updated from maps.map`;
export const OBJECTS = `
  select o.id, o.map_id as map, o.kind, o.data, o.title, o.body, ${stamp('o.updated_at')} as updated,
         coalesce(array(select i.id from maps.image i where i.object_id = o.id order by i.id), '{}') as images
  from maps.object o`;

export function mapAccess(pool: pg.Pool) {
  const find = async (id: string): Promise<MapRow | null> =>
    MAP_ID.test(id) ? ((await pool.query(`${MAP} where id = $1`, [id])).rows[0] ?? null) : null;

  /** The map of the address, if this user may see it. A map one may not see is answered like a missing one. */
  const readable = async (c: Context<MapEnv>) => {
    const map = await find(c.req.param('mapId')!);
    return map && (map.visibility === 'link' || map.owner === c.get('user')?.id) ? map : null;
  };
  const owned = async (c: Context<MapEnv>) => {
    const map = await find(c.req.param('mapId')!);
    return map && map.owner === c.get('user')?.id ? map : null;
  };

  return { find, readable, owned };
}

export const missing = (c: Context<MapEnv>) => c.json({ error: 'no such map' }, 404);
