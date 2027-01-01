import { useTranslation } from 'react-i18next';
import { TriangleAlert } from 'lucide-react';
import type { useCloud } from '@/sieges/hooks/use-cloud';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

interface CloudProps {
  cloud: ReturnType<typeof useCloud>;
}

/** Foot of the sidebar: sign in, or who is signed in. */
function CloudAccount({ cloud }: CloudProps) {
  const { t, i18n } = useTranslation();
  const { user, space } = cloud;
  const megabytes = (bytes: number) =>
    (bytes / 1024 / 1024).toLocaleString(i18n.language, { maximumFractionDigits: 1 });

  if (!user) {
    return (
      <Button variant="outline" size="sm" onClick={() => void cloud.signIn()}>
        {t('cloud.login')}
      </Button>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <div className="mr-auto min-w-0 text-xs text-muted-foreground">
        <p className="truncate">{user.name}</p>
        {space && (
          <p className="tabular-nums">
            {t('cloud.space', { used: megabytes(space.used), limit: megabytes(space.limit) })}
          </p>
        )}
      </div>
      <Button variant="ghost" size="xs" onClick={() => void cloud.signOut()}>
        {t('cloud.logout')}
      </Button>
    </div>
  );
}

/** For somebody whose cloud space is running out. */
function CloudNotice() {
  const { t } = useTranslation();

  return (
    <Alert>
      <TriangleAlert />
      <AlertDescription>{t('cloud.almost_full')}</AlertDescription>
    </Alert>
  );
}

export { CloudAccount, CloudNotice };
