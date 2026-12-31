'use client';

import { Link } from '@/components/link';
import { useTranslation } from 'react-i18next';
import { UserAvatar } from '@/components/user-avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SignInButton, useSession } from '@/components/session';
import { call } from '@/lib/auth';
import { hasAdminPage } from '@/lib/permissions';

/** The right end of the header: sign-in, or the signed-in user's menu. */
export function UserMenu() {
  const { t } = useTranslation();
  const { authUrl, session } = useSession();

  // Nothing until it is known who is looking, so that "sign in" does not flash past a signed-in user.
  if (session.state === 'loading') return <span className="size-10" />;
  if (session.state !== 'user') return <SignInButton size="sm" label={t('account.enter')} />;

  const { user, permissions } = session.me;
  const signOut = async () => {
    await call(authUrl, '/api/auth/sign-out', 'POST', {});
    // Every part of the page that knows the user starts over.
    window.location.reload();
  };

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label={user.name} />}>
        <UserAvatar name={user.name} image={user.image} size="sm" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        {hasAdminPage(permissions) && (
          <DropdownMenuItem render={<Link href="/admin" />}>{t('nav.admin')}</DropdownMenuItem>
        )}
        {hasAdminPage(permissions) && <DropdownMenuSeparator />}
        <DropdownMenuItem onClick={signOut}>{t('account.signOut')}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
