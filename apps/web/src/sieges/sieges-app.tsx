'use client';

import { useMemo, useState, type CSSProperties } from 'react';
import { I18nextProvider } from 'react-i18next';
import { useTheme } from 'next-themes';
import { z } from 'zod';
import { SidebarProvider } from '@/components/ui/sidebar';
import type { Language } from '@/lib/i18n';
import { configure } from './app/cloud/client';
import { SiegeMap } from './components/map/siege-map';
import { useHotkeys } from './hooks/use-hotkeys';
import { useStored } from './hooks/use-stored';
import { siegesI18n } from './i18n';
import 'leaflet/dist/leaflet.css';

export function SiegesApp({ lng, authUrl }: { lng: Language; authUrl: string }) {
  // Before anything inside asks the server.
  configure(authUrl);
  const i18n = useMemo(() => siegesI18n(lng), [lng]);
  return (
    <I18nextProvider i18n={i18n}>
      <Shell />
    </I18nextProvider>
  );
}

function Shell() {
  const { resolvedTheme, setTheme } = useTheme();
  const [help, setHelp] = useState(false);
  // The sidebar of maps. On a phone it is a drawer with a state of its own, closed at first.
  const [isMapsOpen, setIsMapsOpen] = useStored('maps-sidebar', true, { schema: z.boolean() });
  useHotkeys((e) => {
    if (e.ctrlKey || e.metaKey) return false;
    if (e.code === 'KeyD' && !e.shiftKey && !e.altKey) {
      setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');
      return true;
    }
    // «?» на латинской раскладке; на русской та же клавиша с Shift даёт запятую.
    if (!(e.key === '?' || (e.code === 'Slash' && e.shiftKey))) return false;
    setHelp(true);
    return true;
  });

  return (
    // A stacking context of its own: Leaflet's layers must not get over the header of the site.
    <SidebarProvider
      open={isMapsOpen}
      onOpenChange={setIsMapsOpen}
      style={{ '--sidebar-width': '20rem' } as CSSProperties}
      className="relative isolate min-h-0 flex-1 overflow-hidden"
    >
      <SiegeMap isHelpOpen={help} onHelpOpenChange={setHelp} />
    </SidebarProvider>
  );
}
