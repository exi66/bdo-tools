import { AdminLinks, type LinkSection } from '@/components/admin/links';
import { AdminRoleList } from '@/components/admin/roles';
import { AdminSeasonList } from '@/components/admin/seasons';
import type { Me } from '@/lib/api/schemas';
import type { z } from 'zod';

const SECTIONS: LinkSection[] = [
  { title: 'admin.title', empty: 'common.empty', query: 'verified=false' },
  { title: 'admin.linked', empty: 'common.empty', query: 'verified=true' },
];

type Props = { region: string } & Pick<z.infer<typeof Me>, 'permissions'>;

export function AdminPanel({ permissions, region }: Props) {
  return (
    <>
      {permissions.includes('links.manage') && <AdminLinks sections={SECTIONS} />}
      {permissions.includes('seasons.manage') && <AdminSeasonList region={region} />}
      {permissions.includes('roles.manage') && <AdminRoleList />}
    </>
  );
}
