'use client';

import { useEffect, useState } from 'react';
import { LinkList } from '@/components/account/link-list';
import { PlayerSearch } from '@/components/account/player-search';
import { LinkGuide } from '@/components/link-guide';
import { useAttempt } from '@/lib/attempt';
import { SignInButton, useReportUnavailable, useSession } from '@/components/session';
import { useLanguage } from '@/components/use-language';
import { call } from '@/lib/auth';

type Props = { apiUrl: string; region: string };

export function AccountPanel({ apiUrl, region: chosen }: Props) {
  const lng = useLanguage();
  const { authUrl, session, reload } = useSession();
  const attempt = useAttempt();
  const [found, setFound] = useState(0);

  useReportUnavailable();
  // A link may have been confirmed since the session was read.
  useEffect(() => void reload(), [reload]);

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
        {session.state === 'guest' && <SignInButton className="self-start" />}
      </>
    );
  }

  const { links } = session.me;
  const waiting = links.some((link) => !link.verified);
  const verified = links.some((link) => link.verified);

  return (
    <>
      {/* Nothing confirmed yet: show the way, at the step the user is on. */}
      {!verified && <LinkGuide step={waiting ? 3 : found ? 2 : 1} />}
      {links.length > 0 && <LinkList links={links} onRemove={(region) => change('DELETE', region)} />}
      <PlayerSearch
        apiUrl={apiUrl}
        region={chosen}
        lng={lng}
        onFound={setFound}
        onClaim={(region, userNo) => change('PUT', region, userNo)}
      />
    </>
  );
}
