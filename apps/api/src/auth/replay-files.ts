// The replay files: anyone may download one, from here while it is kept and else from the game's CDN, and a user
// may keep a few from being removed here.
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { basename } from 'node:path';
import { Readable } from 'node:stream';
import { Hono } from 'hono';
import type pg from 'pg';
import { transaction } from '../collector/store/db.ts';

export const FAVORITES = 5;

const ID = /^[1-9]\d{0,15}$/;

/** Where the game's CDN has the file, for as long as it does. */
async function cdnOf(pool: pg.Pool, matchId: string): Promise<string | null> {
  if (!ID.test(matchId)) return null;
  const { rows } = await pool.query('select download_url from private.match where id = $1', [matchId]);
  return rows[0]?.download_url ?? null;
}

/** The kept file of a match, if there is one. */
async function fileOf(pool: pg.Pool, matchId: string) {
  if (!ID.test(matchId)) return null;
  const { rows } = await pool.query(
    `select f.replay_path as path, m.record_no, r.code from private.match_fetch f
     join private.match m on m.id = f.match_id join private.region r on r.id = m.region_id
     where f.match_id = $1 and f.replay_path is not null`,
    [matchId],
  );
  if (!rows[0]) return null;
  const info = await stat(rows[0].path).catch(() => null);
  if (!info) return null;
  return {
    path: rows[0].path as string,
    name: `${rows[0].code}_${rows[0].record_no}.repz`,
    size: info.size,
    // The days are counted from when it was put here.
    since: info.ctimeMs,
  };
}

/** For everyone. `userOf` gives who is signed in, whose favourite the file may be. */
export function replayFileRoutes(pool: pg.Pool, keepMs: number, userOf: (headers: Headers) => Promise<string | null>) {
  const routes = new Hono();

  routes.get('/:matchId', async (c) => {
    const matchId = c.req.param('matchId');
    const file = await fileOf(pool, matchId);
    if (!file) {
      const available = Boolean(await cdnOf(pool, matchId));
      return c.json({ available, saved: false, favorite: false, until: null });
    }
    const userId = await userOf(c.req.raw.headers);
    const { rows } = await pool.query(
      `select count(*) > 0 as kept, count(*) filter (where user_id = $2) > 0 as favorite
       from auth.favorite_replay where match_id = $1`,
      [matchId, userId],
    );
    return c.json({
      available: true,
      saved: true,
      favorite: rows[0].favorite,
      // Null for a file somebody keeps. One may also go sooner, when the room runs out.
      until: rows[0].kept ? null : new Date(file.since + keepMs).toISOString(),
    });
  });

  routes.get('/:matchId/file', async (c) => {
    const matchId = c.req.param('matchId');
    const file = await fileOf(pool, matchId);
    if (!file) {
      const url = await cdnOf(pool, matchId);
      return url ? c.redirect(url) : c.json({ error: 'no file' }, 404);
    }
    return c.body(Readable.toWeb(createReadStream(file.path)) as ReadableStream, 200, {
      'content-type': 'application/octet-stream',
      'content-length': String(file.size),
      'content-disposition': `attachment; filename="${basename(file.name)}"`,
    });
  });

  return routes;
}

/** The signed-in user's favourites. The caller has checked the session and set `user`. */
export function myReplayRoutes(pool: pg.Pool) {
  const routes = new Hono<{ Variables: { user: { id: string } } }>();

  routes.get('/', async (c) => {
    const { rows } = await pool.query(
      `select m.id::float8 as "matchId", r.code as region, m.played_at as "playedAt",
         coalesce(m.score_team0, 0) as "scoreTeam0", coalesce(m.score_team1, 0) as "scoreTeam1"
       from auth.favorite_replay v
       join private.match m on m.id = v.match_id join private.region r on r.id = m.region_id
       where v.user_id = $1 order by v.created_at desc`,
      [c.get('user').id],
    );
    return c.json({ replays: rows, limit: FAVORITES });
  });

  routes.put('/:matchId', async (c) => {
    const matchId = c.req.param('matchId');
    // One whose file is gone has nothing to keep.
    if (!(await fileOf(pool, matchId))) return c.json({ error: 'not kept' }, 410);
    const userId = c.get('user').id;
    const added = await transaction(pool, async (db) => {
      // Or two requests at once would both see room for one more.
      await db.query('select pg_advisory_xact_lock(hashtext($1))', [userId]);
      const { rows } = await db.query(
        `select count(*)::int as n, count(*) filter (where match_id = $2) as already
         from auth.favorite_replay where user_id = $1`,
        [userId, matchId],
      );
      if (Number(rows[0].already)) return true;
      if (rows[0].n >= FAVORITES) return false;
      await db.query('insert into auth.favorite_replay (user_id, match_id) values ($1, $2)', [userId, matchId]);
      return true;
    });
    return added ? c.body(null, 204) : c.json({ error: 'too many', limit: FAVORITES }, 409);
  });

  routes.delete('/:matchId', async (c) => {
    const matchId = c.req.param('matchId');
    if (ID.test(matchId)) {
      await pool.query('delete from auth.favorite_replay where user_id = $1 and match_id = $2', [
        c.get('user').id,
        matchId,
      ]);
    }
    return c.body(null, 204);
  });

  return routes;
}
