'use client';

import { useTranslation } from 'react-i18next';
import { Hint } from '@/components/hint';
import { tierName, tierOf } from '@/lib/tiers';
import { cn } from '@/lib/utils';

/** The medal of a rating; `place` on the rank list decides the two above all ratings. */
export function TierIcon({ rating, place, className }: { rating: number; place?: number; className?: string }) {
  const { t } = useTranslation();
  const tier = tierOf(rating, place);
  const name = t(`tiers.${tierName(tier)}`);
  return (
    <Hint label={name}>
      {/* Small files of our own: there is nothing for the image optimizer to do. */}
      {/* oxlint-disable-next-line nextjs/no-img-element */}
      <img
        src={`/solare/tiers/${tier}.webp`}
        alt={name}
        loading="lazy"
        width={96}
        height={96}
        className={cn('size-8 shrink-0', className)}
      />
    </Hint>
  );
}
