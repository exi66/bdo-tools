'use client';

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LinkList } from '@/components/account/link-list';
import { PlayerSearch } from '@/components/account/player-search';
import { ProfileCard } from '@/components/account/profile-card';
import { LinkGuide } from '@/components/link-guide';
import { Button } from '@/components/ui/button';
import { useAttempt } from '@/lib/attempt';
import { call, signIn, useSession } from '@/lib/auth';
import type { Language } from '@/lib/i18n';
import { toastError } from '@/lib/toast';

type Props = { authUrl: string; apiUrl: string; regions: string[]; lng: Language };

export function AccountPanel({ authUrl, apiUrl, regions, lng }: Props) {
  const { t } = useTranslation();
  const { session, reload } = useSession(authUrl);
  const attempt = useAttempt();
  const [found, setFound] = useState(0);

  useEffect(() => {
    if (session.state === 'unavailable') toastError(t('account.unavailable'));
  }, [session.state, t]);

  const change = async (method: 'PUT' | 'DELETE', region: string, userNo?: number) => {
    await attempt(() =>
      call(authUrl, `/api/me/links/${region}`, method, userNo === undefined ? undefined : { userNo: String(userNo) }),
    );
    await reload();
  };

  if (session.state === 'loading') return null;
  if (session.state !== 'user') {
    return (
      <>
        <LinkGuide step={0} />
        {session.state === 'guest' && (
          <Button
            className="self-start"
            onClick={async () => {
              if (!(await signIn(authUrl))) toastError(t('account.unavailable'));
            }}
          >
            {t('account.signIn')}
          </Button>
        )}
      </>
    );
  }

  const { user, links } = session.me;
  const waiting = links.some((link) => !link.verified);
  const verified = links.some((link) => link.verified);

  return (
    <>
      <ProfileCard name={user.name} image={user.image} />
      {/* Nothing confirmed yet: show the way, at the step the user is on. */}
      {!verified && <LinkGuide step={waiting ? 3 : found ? 2 : 1} />}
      {links.length > 0 && <LinkList links={links} onRemove={(region) => change('DELETE', region)} />}
      <PlayerSearch
        apiUrl={apiUrl}
        regions={regions}
        lng={lng}
        onFound={setFound}
        onClaim={(region, userNo) => change('PUT', region, userNo)}
      />
    </>
  );
}
