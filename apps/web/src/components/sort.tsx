'use client';

import { ArrowDownIcon, ArrowUpIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

type Sort = { column: number; ascending: boolean } | null;

/**
 * Sorting by numeric columns: a click puts the largest first, the next one the smallest, the third
 * returns to the order the table opened with. `values` has one getter per sortable column.
 */
export function useSort<T>(values: readonly ((row: T) => number)[], initial: Sort = null) {
  const [sort, setSort] = useState<Sort>(initial);

  const sorted = (rows: T[]) => {
    if (!sort) return rows;
    const value = values[sort.column]!;
    return rows.toSorted((a, b) => (value(a) - value(b)) * (sort.ascending ? 1 : -1));
  };

  /** The head of a sortable column. */
  const header = (column: number, label: ReactNode, align = 'justify-end text-right') => {
    const active = sort?.column === column;
    const Arrow = sort?.ascending ? ArrowUpIcon : ArrowDownIcon;
    const next = !active ? { column, ascending: false } : sort.ascending ? initial : { column, ascending: true };
    return (
      <button
        key={column}
        type="button"
        aria-pressed={active}
        onClick={() => setSort(next)}
        className={cn(
          'flex cursor-pointer items-center gap-1 hover:text-foreground',
          align,
          active && 'text-foreground',
        )}
      >
        {/* Before the label, so that the label stays level with the numbers under it. */}
        {active && <Arrow aria-hidden className="size-4 shrink-0" />}
        {label}
      </button>
    );
  };

  return { sorted, header };
}
