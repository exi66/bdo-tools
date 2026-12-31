'use client';

import Link from 'next/link';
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
import { call, signIn, useSession } from '@/lib/auth';
import { toastError } from '@/lib/toast';

/** The right end of the header: sign-in, or the signed-in user's menu. */
export function UserMenu({ authUrl }: { authUrl: string }) {
  const { t } = useTranslation();
  const { session } = useSession(authUrl);

  // Nothing until it is known who is looking, so that "sign in" does not flash past a signed-in user.
  if (session.state === 'loading') return <span className="size-10" />;
  if (session.state !== 'user') {
    const enter = async () => {
      if (!(await signIn(authUrl))) toastError(t('account.unavailable'));
    };
    return (
      <Button size="sm" onClick={enter}>
        {t('account.enter')}
      </Button>
    );
  }

  const { user, admin } = session.me;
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
        <DropdownMenuItem render={<Link href="/account" />}>{t('account.profile')}</DropdownMenuItem>
        {admin && <DropdownMenuItem render={<Link href="/admin" />}>{t('nav.admin')}</DropdownMenuItem>}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={signOut}>{t('account.signOut')}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
