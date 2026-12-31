'use client';

import { useCallback, type SubmitEvent } from 'react';
import { Hint } from '@/components/hint';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { bodyClass, headClass, Panel } from '@/components/panel';
import { UserAvatar } from '@/components/user-avatar';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { AdminRoles, AdminUsers } from '@/lib/api/schemas';
import { useAttempt } from '@/lib/attempt';
import { useSession } from '@/components/session';
import { useLoad } from '@/components/use-load';
import { call, getJson } from '@/lib/auth';
import { toastError } from '@/lib/toast';
import { cn } from '@/lib/utils';

type Roles = z.infer<typeof AdminRoles>;
type Role = Roles['roles'][number];

/** Has every permission and cannot be changed. */
const ADMIN_ROLE = 'admin';
// On a phone what may be ticked or pressed goes under the name.
const ROLE_COLUMNS = 'grid-cols-[minmax(0,1fr)_auto] gap-y-3 sm:grid-cols-[14rem_minmax(20rem,1fr)_8rem] sm:gap-y-0';
const USER_COLUMNS = 'grid-cols-1 gap-y-2 sm:grid-cols-[minmax(15rem,1fr)_minmax(20rem,2fr)] sm:gap-y-0';

export function AdminRoleList() {
  const { t } = useTranslation();
  const { authUrl } = useSession();
  const attempt = useAttempt();
  const [data, load] = useLoad(
    useCallback(async () => {
      const [roles, users] = await Promise.all([
        getJson(authUrl, '/api/admin/roles', AdminRoles),
        getJson(authUrl, '/api/admin/users', AdminUsers),
      ]);
      return { ...roles, ...users };
    }, [authUrl]),
  );

  const send = async (method: 'PUT' | 'DELETE', path: string, body?: unknown) => {
    await attempt(() => call(authUrl, path, method, body));
    await load();
  };
  const save = (slug: string, name: string, permissions: Role['permissions']) =>
    send('PUT', `/api/admin/roles/${slug}`, { name, permissions });

  const create = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const slug = String(fields.get('slug')).trim();
    if (data?.roles.some((role) => role.slug === slug)) return void toastError(t('admin.roleExists'));
    await save(slug, String(fields.get('name')), []);
    form.reset();
  };

  return (
    <>
      <Panel title={t('admin.roles')} className="min-w-0 sm:min-w-216">
        <div className={cn(headClass(ROLE_COLUMNS), 'max-sm:hidden')}>
          <span className="text-left">{t('admin.role')}</span>
          <span className="text-left">{t('admin.permissions')}</span>
          <span />
        </div>
        {data?.roles.map((role) => (
          <div key={role.slug} className={bodyClass(ROLE_COLUMNS)}>
            <span className="min-w-0 text-left">
              <span className="block truncate font-medium">{role.name}</span>
              <span className="block truncate text-xs text-muted-foreground">{role.slug}</span>
            </span>
            <span className="flex flex-wrap gap-x-4 gap-y-2 text-left max-sm:order-last max-sm:col-span-2">
              {data.permissions.map((permission) => (
                <Hint key={permission} label={permission}>
                  <label className="flex items-center gap-2">
                    <Checkbox
                      checked={role.permissions.includes(permission)}
                      disabled={role.slug === ADMIN_ROLE}
                      onCheckedChange={(checked) =>
                        save(
                          role.slug,
                          role.name,
                          checked
                            ? [...role.permissions, permission]
                            : role.permissions.filter((p) => p !== permission),
                        )
                      }
                    />
                    {t(`permission.${permission}`)}
                  </label>
                </Hint>
              ))}
            </span>
            <span className="flex justify-end">
              {role.slug !== ADMIN_ROLE && (
                <Button size="sm" variant="destructive" onClick={() => send('DELETE', `/api/admin/roles/${role.slug}`)}>
                  {t('admin.delete')}
                </Button>
              )}
            </span>
          </div>
        ))}
        <form onSubmit={create} className="flex gap-2 border-t p-3 max-sm:flex-col">
          <Input
            name="slug"
            placeholder={t('admin.roleSlug')}
            aria-label={t('admin.roleSlug')}
            pattern="[a-z0-9\-]{1,32}"
            required
            className="sm:w-56"
          />
          <Input
            name="name"
            placeholder={t('admin.name')}
            aria-label={t('admin.name')}
            maxLength={50}
            required
            className="sm:w-56"
          />
          <Button type="submit">{t('admin.create')}</Button>
        </form>
      </Panel>
      <Panel title={t('admin.users')} className="min-w-0">
        <div className={cn(headClass(USER_COLUMNS), 'max-sm:hidden')}>
          <span className="text-left">Discord</span>
          <span className="text-left">{t('admin.roles')}</span>
        </div>
        {data?.users.map((user) => (
          <div key={user.userId} className={bodyClass(USER_COLUMNS)}>
            <span className="flex min-w-0 items-center gap-3 text-left">
              <UserAvatar name={user.name} image={user.image} size="lg" />
              <span className="min-w-0">
                <span className="block truncate font-medium">{user.name}</span>
                {user.username && (
                  <span className="block truncate text-xs text-muted-foreground">@{user.username}</span>
                )}
              </span>
            </span>
            <span className="flex flex-wrap gap-2">
              {data.roles.map((role) => {
                const has = user.roles.includes(role.slug);
                return (
                  <Button
                    key={role.slug}
                    size="sm"
                    variant={has ? 'default' : 'outline'}
                    aria-pressed={has}
                    onClick={() => send(has ? 'DELETE' : 'PUT', `/api/admin/users/${user.userId}/roles/${role.slug}`)}
                  >
                    {role.name}
                  </Button>
                );
              })}
            </span>
          </div>
        ))}
      </Panel>
    </>
  );
}
