'use client';

import { ArrowUpIcon } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Hint } from '@/components/hint';
import { Button } from '@/components/ui/button';

const subscribe = (changed: () => void) => {
  window.addEventListener('scroll', changed, { passive: true });
  return () => window.removeEventListener('scroll', changed);
};

/** Appears once a screen has been scrolled past. */
export function ScrollTop() {
  const { t } = useTranslation();
  const scrolled = useSyncExternalStore(
    subscribe,
    () => window.scrollY > window.innerHeight,
    () => false,
  );
  if (!scrolled) return null;
  // Under what takes the whole screen, as the player of a replay does.
  return (
    <div className="fixed right-4 bottom-4 z-40">
      <Hint label={t('common.toTop')}>
        <Button
          variant="outline"
          size="icon-lg"
          className="bg-card shadow-md"
          aria-label={t('common.toTop')}
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        >
          <ArrowUpIcon />
        </Button>
      </Hint>
    </div>
  );
}
