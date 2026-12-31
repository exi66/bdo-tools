import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** A bordered table made of grid rows; scrolls sideways when the screen is narrower than it. */
export function Panel({ title, children, className }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <section className="flex flex-col gap-2">
      {title && <h2 className="font-medium">{title}</h2>}
      <div className="overflow-x-auto border bg-card text-card-foreground">
        <div className={cn('min-w-216', className)}>{children}</div>
      </div>
    </section>
  );
}

/** A row of a panel; `columns` is its grid template, the same for the whole table. */
export const rowClass = (columns: string) => cn('grid items-center gap-x-3 px-3 text-right tabular-nums', columns);

export const headClass = (columns: string) => cn(rowClass(columns), 'border-b py-2 text-xs text-muted-foreground');

export const bodyClass = (columns: string) =>
  cn(rowClass(columns), 'border-b py-2.5 last:border-b-0 hover:bg-foreground/5');
