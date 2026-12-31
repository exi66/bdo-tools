import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { ScrollTop } from '@/components/scroll-top';
import { Header } from '@/components/header';
import { Providers } from '@/components/providers';
import { env, getTranslation } from '@/lib/server';
import '../index.css';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslation();
  return {
    metadataBase: new URL(env().siteUrl),
    title: { default: t('app.title'), template: `%s · ${t('app.title')}` },
    description: t('app.description'),
    openGraph: { siteName: 'bdo-solare', type: 'website' },
    icons: { icon: ['/favicon.ico', '/favicon.svg'], apple: '/favicon.png' },
  };
}

/** Sets the theme class before the first paint. Same key and values as ThemeProvider. */
const THEME_SCRIPT = `try{var t=localStorage.getItem('theme');if(t!=='light'&&t!=='dark')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.classList.add(t)}catch(e){}`;

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { lng } = await getTranslation();
  return (
    <html lang={lng} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <Providers lng={lng}>
          <div className="flex min-h-svh flex-col">
            <Header lng={lng} authUrl={env().authUrl} />
            <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 p-4 text-sm">{children}</main>
            <ScrollTop />
          </div>
        </Providers>
      </body>
    </html>
  );
}
