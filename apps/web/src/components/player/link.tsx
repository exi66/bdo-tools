'use client';

import { AdminLinks } from '@/components/admin/links';
import { useSession } from '@/components/session';

/** On a player's page an admin sees whose it is. Nobody else is shown anything. */
export function PlayerLink({ region, userNo }: { region: string; userNo: string }) {
  const { session } = useSession();
  if (session.state !== 'user' || !session.me.permissions.includes('links.manage')) return null;
  const query = new URLSearchParams({ region, userNo }).toString();
  return <AdminLinks sections={[{ title: 'admin.playerLink', empty: 'admin.notLinked', query }]} withStatus />;
}
