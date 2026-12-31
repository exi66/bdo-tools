// Roles, their permissions and who has them.
import { Hono } from 'hono';
import type pg from 'pg';
import { bodyOf } from '../http.ts';
import { ADMIN_ROLE, PERMISSIONS } from './permissions.ts';

export function roleRoutes(pool: pg.Pool) {
  const routes = new Hono();

  routes.get('/', async (c) => {
    const { rows } = await pool.query(
      `select r.slug, r.name,
              array(select permission from auth.role_permission p where p.role = r.slug order by 1) as permissions
       from auth.role r order by r.created_at, r.slug`,
    );
    const roles = rows.map((role) => (role.slug === ADMIN_ROLE ? { ...role, permissions: PERMISSIONS } : role));
    return c.json({ permissions: PERMISSIONS, roles });
  });

  // Creates a role or replaces its name and permissions.
  routes.put('/:slug', async (c) => {
    const slug = c.req.param('slug');
    if (slug === ADMIN_ROLE) return c.json({ error: 'this role cannot be changed' }, 400);
    const { name, permissions } = await bodyOf(c.req.raw);
    if (!/^[a-z0-9-]{1,32}$/.test(slug) || typeof name !== 'string' || !name.trim() || name.length > 50)
      return c.json({ error: 'a bad role' }, 400);
    if (!Array.isArray(permissions) || !permissions.every((p) => (PERMISSIONS as readonly unknown[]).includes(p)))
      return c.json({ error: 'a bad permission' }, 400);
    // One statement, so that a role is never seen half changed.
    await pool.query(
      `with saved as (
         insert into auth.role (slug, name) values ($1, $2)
         on conflict (slug) do update set name = excluded.name returning slug
       ), dropped as (
         delete from auth.role_permission where role = $1 and permission <> all($3::text[])
       )
       insert into auth.role_permission (role, permission)
       select saved.slug, unnest($3::text[]) from saved on conflict do nothing`,
      [slug, name.trim(), permissions],
    );
    return c.body(null, 204);
  });

  routes.delete('/:slug', async (c) => {
    if (c.req.param('slug') === ADMIN_ROLE) return c.json({ error: 'this role cannot be deleted' }, 400);
    const result = await pool.query('delete from auth.role where slug = $1', [c.req.param('slug')]);
    return result.rowCount ? c.body(null, 204) : c.json({ error: 'no such role' }, 404);
  });

  return routes;
}

export function userRoutes(pool: pg.Pool) {
  const routes = new Hono();

  // Everyone who has signed in, the newest first.
  routes.get('/', async (c) => {
    const { rows } = await pool.query(
      `select u.id as "userId", u.name, u.username, u.image,
              array(select role from auth.user_role r where r.user_id = u.id order by 1) as roles
       from auth."user" u order by u."createdAt" desc limit 200`,
    );
    return c.json({ users: rows });
  });

  routes.put('/:userId/roles/:slug', async (c) => {
    const result = await pool.query(
      `insert into auth.user_role (user_id, role)
       select u.id, r.slug from auth."user" u, auth.role r where u.id = $1 and r.slug = $2
       on conflict (user_id, role) do update set role = excluded.role`,
      [c.req.param('userId'), c.req.param('slug')],
    );
    return result.rowCount ? c.body(null, 204) : c.json({ error: 'no such user or role' }, 404);
  });

  routes.delete('/:userId/roles/:slug', async (c) => {
    await pool.query('delete from auth.user_role where user_id = $1 and role = $2', [
      c.req.param('userId'),
      c.req.param('slug'),
    ]);
    return c.body(null, 204);
  });

  return routes;
}
