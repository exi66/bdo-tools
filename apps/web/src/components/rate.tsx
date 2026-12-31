import { DimZero } from '@/components/dim-zero';
import { Missing } from '@/components/missing';
import { percent } from '@/lib/format';

/** A win rate in percent; null when there were no games. */
export function Rate({ value }: { value: number | null }) {
  return value === null ? <Missing /> : <DimZero value={percent(value)} />;
}
