'use client';

import { useTranslation } from 'react-i18next';
import { UserAvatar } from '@/components/user-avatar';

export function ProfileCard({ name, image }: { name: string; image: string | null }) {
  const { t } = useTranslation();
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-medium">{t('titles.profile')}</h2>
      <div className="flex items-center gap-4 border bg-muted px-4 py-5">
        <UserAvatar name={name} image={image} size="lg" />
        <div>
          <h1 className="text-2xl font-bold">{name}</h1>
          <p className="text-muted-foreground">Discord</p>
        </div>
      </div>
    </section>
  );
}
