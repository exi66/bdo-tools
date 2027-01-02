import { Bot } from 'lucide-react';
import type { Metadata } from 'next';
import { BrandLogo } from '@/components/brand-logo';
import { Link } from '@/components/link';
import SiegesIcon from '@/assets/map/castle.svg';
import { SolareIcon } from '@/components/solare-icon';
import { getTranslation } from '@/lib/server';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslation();
  // The layout's template is for the pages under it, not for this one.
  return { title: `${t('nav.home')} | ${t('app.title')}` };
}

export default async function HomePage() {
  const { t } = await getTranslation();
  const tools = [
    { href: '/solare', title: t('nav.solare'), text: t('solare.description'), icon: <SolareIcon aria-hidden /> },
    {
      href: '/sieges',
      title: t('nav.sieges'),
      text: t('sieges.description'),
      icon: <SiegesIcon aria-hidden width={24} height={24} />,
    },
    { href: '/umaru', title: t('nav.umaru'), text: t('umaru.description'), icon: <Bot aria-hidden /> },
  ];
  return (
    // In the middle of what the header leaves, a little above centre.
    <div className="flex flex-1 flex-col items-center justify-center gap-10 pt-6 pb-16">
      {/* The mark, and under its right half whom the site is for. */}
      <h1 className="flex w-80 flex-col items-end gap-1 sm:w-96">
        <BrandLogo alt="exi.moe" className="h-auto w-full" />
        <span className="text-brand-gradient text-xs font-bold whitespace-nowrap sm:text-sm">{t('app.tagline')}</span>
      </h1>
      <nav className="flex w-full flex-wrap justify-center gap-4">
        {tools.map((tool) => (
          <Link
            key={tool.href}
            href={tool.href}
            className="group flex w-full flex-col gap-3 border bg-card p-5 text-card-foreground hover:border-foreground/30 hover:bg-foreground/5 sm:w-72"
          >
            <span className="transition-transform *:size-8 group-hover:-rotate-6">{tool.icon}</span>
            <span className="font-medium">{tool.title}</span>
            <span className="text-muted-foreground">{tool.text}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
