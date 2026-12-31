'use client';

import { Link } from '@/components/link';
import { useTranslation } from 'react-i18next';
import { Hint } from '@/components/hint';
import { Missing } from '@/components/missing';
import { ResultMark } from '@/components/result-mark';
import type { Recent } from '@/lib/api';

/** The last battles of a player, each leading to its match. */
export function RecentMarks({ recent, userNo }: { recent: Recent; userNo: number }) {
  const { t } = useTranslation();
  if (!recent.length)
    return (
      <span className="text-center">
        <Missing />
      </span>
    );
  return (
    <span className="flex justify-center gap-1">
      {recent.map((m) => {
        const label = t(m.won === null ? 'stats.draw' : m.won ? 'stats.win' : 'stats.loss');
        return (
          <Hint key={m.match_id} label={label}>
            <Link href={`/solare/match/${m.match_id}?player=${userNo}`} aria-label={label} className="hover:opacity-70">
              <ResultMark won={m.won} />
            </Link>
          </Hint>
        );
      })}
    </span>
  );
}
