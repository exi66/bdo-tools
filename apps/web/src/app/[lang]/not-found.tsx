import { Link } from '@/components/link';
import { Button } from '@/components/ui/button';
import { getTranslation } from '@/lib/server';

export default async function NotFound() {
  const { t } = await getTranslation();
  return (
    // In the middle of what the header leaves, a little above centre.
    <div className="flex flex-1 flex-col items-center justify-center gap-4 pb-24">
      <p className="text-8xl font-bold text-foreground/15">404</p>
      <h1 className="font-medium">{t('common.notFound')}</h1>
      <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/" />}>
        {t('common.toHome')}
      </Button>
    </div>
  );
}
