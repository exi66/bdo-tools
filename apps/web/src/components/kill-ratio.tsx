import { CrownIcon } from 'lucide-react';
import { DimZero } from '@/components/dim-zero';
import { Hint } from '@/components/hint';
import { fraction } from '@/lib/format';

/** Kills per death; without a death it is the kills themselves, marked with a crown. */
export function KillRatio({ kills, deaths, flawless }: { kills: number; deaths: number; flawless: string }) {
  if (deaths || !kills) return <DimZero value={fraction(kills / (deaths || 1))} />;
  return (
    <span className="inline-flex items-center gap-1">
      <Hint label={flawless}>
        <span className="inline-flex" aria-label={flawless}>
          <CrownIcon aria-hidden className="size-4 text-win" />
        </span>
      </Hint>
      {fraction(kills)}
    </span>
  );
}
