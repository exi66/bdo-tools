// A replay put in the workers' queue by hand, whoever played the match.
import { Hono } from 'hono';
import type pg from 'pg';
import { KNOWN_GAME_VERSION } from '../parser/index.ts';

// What there is to say about the replay of one match. A file the CDN has removed may still be saved here.
const STATE = `
  select case
    when exists (select from private.match_track t where t.match_id = m.id) then 'done'
    when j.status = 'pending' then 'queued'
    when f.status <> 'parsed' or m.game_version is distinct from $2
      or (m.download_url is null and f.replay_path is null) then 'unavailable'
    when j.status in ('failed', 'expired') then j.status
    else 'none'
  end as state
  from private.match m
  join private.match_fetch f on f.match_id = m.id
  left join private.replay_job j on j.match_id = m.id
  where m.id = $1`;

export function replayRoutes(pool: pg.Pool) {
  const routes = new Hono();

  const stateOf = async (matchId: string): Promise<string | undefined> => {
    if (!/^[1-9]\d{0,15}$/.test(matchId)) return undefined;
    const { rows } = await pool.query(STATE, [matchId, KNOWN_GAME_VERSION]);
    return rows[0]?.state;
  };

  routes.get('/:matchId', async (c) => {
    const state = await stateOf(c.req.param('matchId'));
    return state ? c.json({ state }) : c.json({ error: 'no such match' }, 404);
  });

  routes.post('/:matchId', async (c) => {
    const matchId = c.req.param('matchId');
    const state = await stateOf(matchId);
    if (!state) return c.json({ error: 'no such match' }, 404);
    // An expired one has no file left, neither here nor on the CDN.
    if (state === 'unavailable' || state === 'expired') return c.json({ error: 'nothing to parse' }, 409);
    if (state === 'done') return c.json({ state });
    // Asked for by a person, it goes before the queue of the collectors.
    await pool.query(
      `insert into private.replay_job (match_id, path, manual)
       select match_id, replay_path, true from private.match_fetch where match_id = $1
       on conflict (match_id) do update set path = excluded.path, manual = true, status = 'pending',
         attempts = 0, retry_at = now(), error = null, updated_at = now()
       where replay_job.status <> 'pending' or not replay_job.manual`,
      [matchId],
    );
    // It may have been waiting already, which moving it forward does not change.
    return c.json({ state: 'queued', already: state === 'queued' });
  });

  return routes;
}
