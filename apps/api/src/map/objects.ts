// The markers and drawings of a map, and their screenshots.
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import type pg from 'pg';
import type { Hub } from './hub.ts';
import { mapAccess, missing, OBJECTS, usedBytes, type MapEnv } from './model.ts';

const IMAGES_PER_MARKER = 5;
const IMAGE_BYTES = 2 * 1024 * 1024;
const IMAGE_TYPES = ['image/webp', 'image/png', 'image/jpeg'];
/** A pen stroke has up to 5000 points, about 80 KB. */
const DATA_LENGTH = 200_000;

const OBJECT_ID = /^[a-z0-9]{15}$/;
const IMAGE_ID = /^[A-Za-z0-9-]{1,64}$/;

/** Under /:mapId/objects. `spaceOf` is how many bytes the maps of a user may weigh. */
export function objectRoutes(pool: pg.Pool, hub: Hub, spaceOf: (userId: string) => Promise<number>) {
  const routes = new Hono<MapEnv>();
  const { owned, readable } = mapAccess(pool);

  // Creates the object or changes it. A form: "object" is its JSON, "images" are screenshots to add, each
  // named "<id>.<ext>", "remove" is a JSON list of ids of screenshots to remove.
  routes.put(
    '/:mapId/objects/:objectId',
    bodyLimit({ maxSize: IMAGES_PER_MARKER * IMAGE_BYTES + 2 * DATA_LENGTH }),
    async (c) => {
      const map = await owned(c);
      if (!map) return missing(c);
      const objectId = c.req.param('objectId');
      if (!OBJECT_ID.test(objectId)) return c.json({ error: 'a bad id' }, 400);

      const form = await c.req.formData().catch(() => null);
      let fields: Record<string, unknown>;
      let remove: unknown;
      try {
        fields = JSON.parse(String(form?.get('object')));
        remove = JSON.parse(String(form?.get('remove') ?? '[]'));
      } catch {
        return c.json({ error: 'a bad form' }, 400);
      }
      const { kind, data, title = '', body = '' } = fields ?? {};
      const encoded = JSON.stringify(data);
      if (
        (kind !== 'marker' && kind !== 'drawing') ||
        !encoded ||
        encoded.length > DATA_LENGTH ||
        typeof title !== 'string' ||
        title.length > 200 ||
        typeof body !== 'string' ||
        body.length > 20_000 ||
        !Array.isArray(remove)
      )
        return c.json({ error: 'a bad object' }, 400);
      const images = form!.getAll('images').filter((value) => typeof value !== 'string');
      for (const image of images) {
        if (!IMAGE_ID.test(image.name.split('.')[0]!) || !IMAGE_TYPES.includes(image.type) || image.size > IMAGE_BYTES)
          return c.json({ error: 'a bad image' }, 400);
      }

      const space = await spaceOf(map.owner);
      const db = await pool.connect();
      try {
        await db.query('begin');
        // The client sends several objects at once: one user's writes are counted in turn.
        await db.query('select pg_advisory_xact_lock(hashtext($1))', [map.owner]);
        const before = await usedBytes(db, map.owner);
        const saved = await db.query(
          `insert into maps.object as o (id, map_id, kind, data, title, body) values ($1, $2, $3, $4, $5, $6)
           on conflict (id) do update
           set data = excluded.data, title = excluded.title, body = excluded.body, updated_at = now()
           where o.map_id = excluded.map_id and o.kind = excluded.kind`,
          [objectId, map.id, kind, encoded, title, body],
        );
        // The id belongs to an object of another map.
        if (!saved.rowCount) {
          await db.query('rollback');
          return c.json({ error: 'the id is taken' }, 409);
        }
        await db.query('delete from maps.image where object_id = $1 and id = any($2)', [objectId, remove]);
        for (const image of images) {
          await db.query(
            `insert into maps.image (object_id, id, type, bytes) values ($1, $2, $3, $4) on conflict do nothing`,
            [objectId, image.name.split('.')[0], image.type, Buffer.from(await image.arrayBuffer())],
          );
        }
        const count = await db.query('select count(*)::int as n from maps.image where object_id = $1', [objectId]);
        if (count.rows[0].n > IMAGES_PER_MARKER) {
          await db.query('rollback');
          return c.json({ error: 'too many images' }, 400);
        }
        // Who is already over (the right was taken away) may still change what does not add weight.
        const after = await usedBytes(db, map.owner);
        if (after > space && after > before) {
          await db.query('rollback');
          return c.json({ error: 'full' }, 409);
        }
        await db.query('commit');
      } catch (error) {
        await db.query('rollback');
        throw error;
      } finally {
        db.release();
      }

      const record = (await pool.query(`${OBJECTS} where o.id = $1`, [objectId])).rows[0];
      hub.send(map.id, 'object', { record });
      return c.json(record);
    },
  );

  routes.delete('/:mapId/objects/:objectId', async (c) => {
    const map = await owned(c);
    if (!map) return missing(c);
    const id = c.req.param('objectId');
    const result = await pool.query('delete from maps.object where id = $1 and map_id = $2', [id, map.id]);
    if (!result.rowCount) return c.json({ error: 'no such object' }, 404);
    hub.send(map.id, 'object', { deleted: id });
    return c.body(null, 204);
  });

  routes.get('/:mapId/objects/:objectId/images/:imageId', async (c) => {
    const map = await readable(c);
    if (!map) return missing(c);
    const { rows } = await pool.query(
      `select i.type, i.bytes from maps.image i join maps.object o on o.id = i.object_id
       where o.map_id = $1 and o.id = $2 and i.id = $3`,
      [map.id, c.req.param('objectId'), c.req.param('imageId')],
    );
    if (!rows[0]) return c.json({ error: 'no such image' }, 404);
    // An image never changes under its id. Private: the map may be closed again.
    return c.body(new Uint8Array(rows[0].bytes), 200, {
      'content-type': rows[0].type,
      'cache-control': 'private, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
    });
  });

  return routes;
}
