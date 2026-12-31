import { AdminLinks, type LinkSection } from '@/components/admin-links';
import { AdminSeasonList } from '@/components/admin-seasons';

const SECTIONS: LinkSection[] = [
  { title: 'admin.title', empty: 'common.empty', query: 'verified=false' },
  { title: 'admin.linked', empty: 'common.empty', query: 'verified=true' },
];

export function AdminPanel({ authUrl }: { authUrl: string }) {
  return (
    <>
      <AdminLinks authUrl={authUrl} sections={SECTIONS} />
      <AdminSeasonList authUrl={authUrl} />
    </>
  );
}
