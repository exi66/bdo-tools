import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** A bordered table made of grid rows; scrolls sideways when the screen is narrower than it. */
export function Panel({
  title,
  note,
  children,
  className,
  stickyHead,
}: {
  title?: string;
  /** At the other end of the title's line: how old the data is. */
  note?: ReactNode;
  children: ReactNode;
  className?: string;
  /** The page scrolls under the head of the table. Only where the table fits without scrolling sideways. */
  stickyHead?: boolean;
}) {
  return (
    <section className="flex flex-col gap-2">
      {title && (
        <div className="flex flex-wrap items-baseline justify-between gap-x-6">
          <h2 className="font-medium">{title}</h2>
          {note && <p className="text-[0.6875rem] text-muted-foreground/70">{note}</p>}
        </div>
      )}
      <div
        className={cn(
          '@container border bg-card text-card-foreground',
          stickyHead ? 'max-lg:overflow-x-auto' : 'overflow-x-auto',
        )}
      >
        <div className={cn('min-w-216', className)}>{children}</div>
      </div>
    </section>
  );
}

/** What a table says when it has no rows: in the middle of what is seen of it, however wide the table is. */
export function EmptyRow({ children }: { children: ReactNode }) {
  return <p className="sticky left-0 w-[100cqw] px-3 py-8 text-center text-muted-foreground">{children}</p>;
}

/** A row of a panel; `columns` is its grid template, the same for the whole table. */
export const rowClass = (columns: string) => cn('grid items-center gap-x-3 px-3 text-right tabular-nums', columns);

export const headClass = (columns: string) => cn(rowClass(columns), 'border-b py-2 text-xs text-muted-foreground');

export const bodyClass = (columns: string) =>
  cn(rowClass(columns), 'border-b py-2.5 last:border-b-0 hover:bg-foreground/5');
