// What a user may do. A new right is a new slug here; admins give it to a role on the site.
import type pg from 'pg';

export const PERMISSIONS = [
  'maps.extra',
  'links.manage',
  'seasons.manage',
  'roles.manage',
  'umaru.say',
  'replays.queue',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

/** Has every permission and cannot be changed. */
export const ADMIN_ROLE = 'admin';

/** Everything for `ADMIN_DISCORD_IDS` and the admin role, else what the roles of the user give. */
export async function permissionsOf(pool: pg.Pool, admins: Set<string>, userId: string): Promise<Permission[]> {
  const { rows } = await pool.query(
    `select exists (select from auth.account where "userId" = $1 and "providerId" = 'discord' and "accountId" = any($2))
            or exists (select from auth.user_role where user_id = $1 and role = $3) as everything,
            array(select p.permission from auth.user_role u join auth.role_permission p using (role)
                  where u.user_id = $1) as permissions`,
    [userId, [...admins], ADMIN_ROLE],
  );
  return PERMISSIONS.filter((permission) => rows[0].everything || rows[0].permissions.includes(permission));
}

/** The same for somebody known by a Discord id only, as the bot knows people. */
export async function discordCan(pool: pg.Pool, admins: Set<string>, discordId: string, permission: Permission) {
  if (admins.has(discordId)) return true;
  const { rows } = await pool.query(
    `select "userId" from auth.account where "accountId" = $1 and "providerId" = 'discord'`,
    [discordId],
  );
  return Boolean(rows[0]) && (await permissionsOf(pool, admins, rows[0].userId)).includes(permission);
}
