'use client';

import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { ScrollTop } from '@/components/scroll-top';
import { stripLanguage } from '@/lib/i18n';

/** Around a page: the usual column with the footer, or the whole rest of the window for the map. */
export function PageFrame({ children, footer }: { children: ReactNode; footer: ReactNode }) {
  if (stripLanguage(usePathname()) === '/sieges/map') {
    return <main className="flex h-[calc(100svh-4rem)] flex-col text-sm">{children}</main>;
  }
  return (
    <>
      <main className="mx-auto flex w-[90vw] flex-1 flex-col gap-4 py-4 text-sm sm:container">{children}</main>
      {footer}
      <ScrollTop />
    </>
  );
}
