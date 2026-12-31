'use client';

import { useMemo, type ReactNode } from 'react';
import i18next from 'i18next';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import { ThemeProvider } from 'next-themes';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { SessionProvider } from '@/components/session';
import { initOptions, type Language } from '@/lib/i18n';

type Props = { lng: Language; authUrl: string; children: ReactNode };

export function Providers({ lng, authUrl, children }: Props) {
  const i18n = useMemo(() => {
    const instance = i18next.createInstance();
    void instance.use(initReactI18next).init(initOptions(lng));
    return instance;
  }, [lng]);
  return (
    <I18nextProvider i18n={i18n}>
      {/* The same key and values as the other exi.moe projects, so the theme is shared. */}
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
        {/* Before the page: it must be listening when the page's own effects raise a toast. */}
        {/* Raised above the scroll-to-top button. */}
        <Toaster richColors position="bottom-right" offset={{ bottom: 64 }} mobileOffset={{ bottom: 64 }} />
        <TooltipProvider>
          <SessionProvider authUrl={authUrl}>{children}</SessionProvider>
        </TooltipProvider>
      </ThemeProvider>
    </I18nextProvider>
  );
}
