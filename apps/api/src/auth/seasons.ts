// Seasons are not in the collected data: the admin enters them. Which season a match belongs to is derived
// by the views from its date, so a change here shows at once.
import { Hono } from 'hono';
import type pg from 'pg';

const LIST = `
  select s.id, r.code as region, s.name, s.type, lower(s.period) as "startsAt", upper(s.period) as "endsAt"
  from private.season s
  join private.region r on r.id = s.region_id
  order by lower(s.period) desc, r.code`;

/** The values of a season as the queries take them, or null when the body is not one. */
function read(body: unknown): string[] | null {
  const { region, name, type, startsAt, endsAt } = (body ?? {}) as Record<string, unknown>;
  const values = [region, typeof name === 'string' ? name.trim() : name, type, startsAt, endsAt];
  if (!values.every((value): value is string => typeof value === 'string' && value.length > 0 && value.length <= 100))
    return null;
  return Date.parse(values[3]!) < Date.parse(values[4]!) ? values : null;
}

/** Postgres refusing a season that clashes with another one of its region. */
const CLASHES: Record<string, string> = { '23505': 'name', '23P01': 'period' };

export function seasonRoutes(pool: pg.Pool) {
  const routes = new Hono();

  routes.get('/', async (c) => {
    const [seasons, regions, types] = await Promise.all([
      pool.query(LIST),
      pool.query('select code from private.region order by code'),
      pool.query('select code from private.season_type order by code'),
    ]);
    const codes = (result: pg.QueryResult) => result.rows.map((row) => row.code as string);
    return c.json({ seasons: seasons.rows, regions: codes(regions), types: codes(types) });
  });

  /** Saves the season of the body: a new one, or the one with this id. */
  const save = async (body: unknown, id?: string) => {
    const values = read(body);
    if (!values) return { status: 400 as const, error: 'region, name, type and a period are required' };
    // Region and type are looked up, so that unknown ones save nothing.
    const source = `from private.region r, private.season_type t where r.code = $1 and t.code = $3`;
    try {
      const result = id
        ? await pool.query(
            `update private.season s set region_id = r.id, name = $2, type = t.code, period = tstzrange($4, $5)
             ${source} and s.id = $6`,
            [...values, id],
          )
        : await pool.query(
            `insert into private.season (region_id, name, type, period)
             select r.id, $2, t.code, tstzrange($4, $5) ${source}`,
            values,
          );
      return result.rowCount ? null : { status: 404 as const, error: 'no such season, region or type' };
    } catch (error) {
      const clash = CLASHES[(error as { code?: string }).code ?? ''];
      if (!clash) throw error;
      return { status: 409 as const, error: clash };
    }
  };

  const isId = (id: string) => /^[1-9]\d{0,8}$/.test(id);
  const body = (request: Request): Promise<unknown> => request.json().catch(() => null);

  routes.post('/', async (c) => {
    const failure = await save(await body(c.req.raw));
    return failure ? c.json({ error: failure.error }, failure.status) : c.body(null, 201);
  });

  routes.put('/:id', async (c) => {
    const id = c.req.param('id');
    if (!isId(id)) return c.json({ error: 'no such season' }, 404);
    const failure = await save(await body(c.req.raw), id);
    return failure ? c.json({ error: failure.error }, failure.status) : c.body(null, 204);
  });

  routes.delete('/:id', async (c) => {
    const id = c.req.param('id');
    const result = isId(id) && (await pool.query('delete from private.season where id = $1', [id]));
    return result && result.rowCount ? c.body(null, 204) : c.json({ error: 'no such season' }, 404);
  });

  return routes;
}
