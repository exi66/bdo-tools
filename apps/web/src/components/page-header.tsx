import type { ReactNode } from 'react';

/** The head of a page, as on exi.moe: a large title and a line under it, with the page's main action beside. */
export function PageHeader({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4 pt-6 pb-3">
      <div className="flex min-w-0 flex-col gap-2">
        <h1 className="text-3xl font-extrabold">{title}</h1>
        <p className="text-base text-muted-foreground">{description}</p>
      </div>
      {action}
    </header>
  );
}
