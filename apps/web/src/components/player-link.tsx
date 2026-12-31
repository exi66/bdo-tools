'use client';

import { AdminLinks } from '@/components/admin-links';
import { useSession } from '@/lib/auth';

/** On a player's page an admin sees whose it is. Nobody else is shown anything. */
export function PlayerLink({ authUrl, region, userNo }: { authUrl: string; region: string; userNo: string }) {
  const { session } = useSession(authUrl);
  if (session.state !== 'user' || !session.me.admin) return null;
  const query = new URLSearchParams({ region, userNo }).toString();
  return (
    <AdminLinks
      authUrl={authUrl}
      sections={[{ title: 'admin.playerLink', empty: 'admin.notLinked', query }]}
      withStatus
    />
  );
}
