'use client';

import dynamic from 'next/dynamic';
import type { Language } from '@/lib/i18n';

// Leaflet and IndexedDB exist only in the browser.
const SiegesApp = dynamic(() => import('@/sieges/sieges-app').then((module) => module.SiegesApp), { ssr: false });

export function SiegesPage(props: { lng: Language; authUrl: string }) {
  return <SiegesApp {...props} />;
}
