import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { PageFrame } from '@/components/page-frame';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { Providers } from '@/components/providers';
import { env, getRegion, getTranslation } from '@/lib/server';
import '@/index.css';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslation();
  return {
    metadataBase: new URL(env().siteUrl),
    title: { default: t('app.title'), template: `%s | ${t('app.title')}` },
    description: t('app.description'),
    openGraph: { siteName: 'bdo.exi.moe', type: 'website' },
    icons: { icon: ['/favicon.ico', '/favicon.svg'], apple: '/favicon.png' },
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { lng } = await getTranslation();
  const region = await getRegion();
  const { authUrl, regions } = env();
  return (
    <html lang={lng} suppressHydrationWarning>
      <body>
        <Providers lng={lng} authUrl={authUrl}>
          <div className="flex min-h-svh flex-col">
            <Header lng={lng} region={region} regions={regions} />
            <PageFrame footer={<Footer />}>{children}</PageFrame>
          </div>
        </Providers>
      </body>
    </html>
  );
}
