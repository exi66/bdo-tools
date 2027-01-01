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
  const { t } = useTranslation();
  const { user } = cloud;

  if (!user) {
    return (
      <Button variant="outline" size="sm" onClick={() => void cloud.signIn()}>
        {t('cloud.login')}
      </Button>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <span className="mr-auto truncate text-xs text-muted-foreground">{user.name}</span>
      <Button variant="ghost" size="xs" onClick={() => void cloud.signOut()}>
        {t('cloud.logout')}
      </Button>
    </div>
  );
}

/** What cloud maps are, for somebody signed in who may not make them. */
function CloudNotice() {
  const { t } = useTranslation();

  return (
    <Alert>
      <TriangleAlert />
      <AlertDescription>
        <p>{t('cloud.experimental')}</p>
        <ul className="mb-4 list-disc pl-4">
          {t('cloud.features')
            .split('\n')
            .map((feature) => (
              <li key={feature}>{feature}</li>
            ))}
        </ul>
        <p>{t('cloud.no_access')}</p>
      </AlertDescription>
    </Alert>
  );
}

export { CloudAccount, CloudNotice };
