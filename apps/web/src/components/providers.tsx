'use client';

import { useMemo, type ReactNode } from 'react';
import i18next from 'i18next';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import { ThemeProvider, useTheme } from '@/components/theme-provider';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { initOptions, type Language } from '@/lib/i18n';

/** The library's toaster reads another theme provider, so the site's theme is handed to it. */
function Toasts() {
  return <Toaster theme={useTheme().theme} richColors position="top-center" />;
}

export function Providers({ lng, children }: { lng: Language; children: ReactNode }) {
  const i18n = useMemo(() => {
    const instance = i18next.createInstance();
    void instance.use(initReactI18next).init(initOptions(lng));
    return instance;
  }, [lng]);
  return (
    <I18nextProvider i18n={i18n}>
      <ThemeProvider>
        {/* Before the page: it must be listening when the page's own effects raise a toast. */}
        <Toasts />
        <TooltipProvider>{children}</TooltipProvider>
      </ThemeProvider>
    </I18nextProvider>
  );
}
