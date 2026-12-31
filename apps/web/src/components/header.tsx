'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { BrandLogo } from '@/components/brand-logo';
import { useTranslation } from 'react-i18next';
import { useTheme } from 'next-themes';
import { Menu, Moon, Sun, XIcon } from 'lucide-react';
import { Link } from '@/components/link';
import { MainNav, SideNav } from '@/components/main-nav';
import { LanguageMenu, RegionMenu } from '@/components/locale-menu';
import { Hint } from '@/components/hint';
import { UserMenu } from '@/components/user-menu';
import { Button } from '@/components/ui/button';
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { LANGUAGE_KEY, languagePath, stripLanguage, type Language } from '@/lib/i18n';
import { inRegion, ladderPath, REGION_KEY, regionInPath, stripRegion } from '@/lib/region';

function Logo({ className, onClick }: { className?: string; onClick?: () => void }) {
  const { t } = useTranslation();
  return (
    <Link href="/" aria-label={t('app.title')} className={className} onClick={onClick}>
      <BrandLogo className="h-6 w-auto transition-transform hover:-rotate-6" />
    </Link>
  );
}

/** On a phone the sections do not fit beside the rest, so they are in a panel at the side. */
function SideMenu() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="ghost" size="icon" className="sm:hidden" aria-label={t('nav.menu')} />}>
        <Menu />
      </SheetTrigger>
      <SheetContent side="left" className="gap-0" showCloseButton={false}>
        {/* As high as the header of the site, the mark as the title and the cross in line with it. */}
        <SheetHeader className="h-16 shrink-0 flex-row items-center justify-between border-b px-4 py-0">
          <SheetTitle className="sr-only">{t('nav.menu')}</SheetTitle>
          {/* The only way home on a phone, whose header has no room for the mark. */}
          <Logo onClick={() => setOpen(false)} />
          <SheetClose render={<Button variant="ghost" size="icon-sm" aria-label={t('close')} />}>
            <XIcon />
          </SheetClose>
        </SheetHeader>
        <SideNav onNavigate={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}

type Props = { lng: Language; region: string; regions: string[] };

export function Header({ lng, region, regions }: Props) {
  const { t } = useTranslation();
  const { resolvedTheme, setTheme } = useTheme();
  // A link may name another region than the chosen one: the header says what is on the page.
  const page = stripLanguage(usePathname());
  const named = regionInPath(page);
  const shown = regions.find((r) => r === named) ?? region;

  const changeRegion = (next: string) => {
    if (next === shown) return;
    document.cookie = `${REGION_KEY}=${next}; path=/; max-age=31536000; samesite=lax`;
    // A player or a match belongs to one region: in another there is only the ladder.
    const single = /^\/solare\/(match|player)\//.test(stripRegion(page));
    const target = single ? ladderPath(next) : inRegion(page, next);
    window.location.assign(languagePath(lng, target) + (single ? '' : window.location.search));
  };

  const changeLanguage = (language: Language) => {
    document.cookie = `${LANGUAGE_KEY}=${language}; path=/; max-age=31536000; samesite=lax`;
    // The same key as the other exi.moe projects keep.
    localStorage.setItem(LANGUAGE_KEY, language);
    // A full load: the layout would be mounted anew anyway, and next-themes warns about its script then.
    window.location.assign(languagePath(language, stripLanguage(window.location.pathname)) + window.location.search);
  };

  return (
    <header className="sticky top-0 z-40 h-16 w-full border-b bg-card">
      <div className="mx-auto flex h-full w-[95vw] items-center justify-between gap-2 sm:container">
        <div className="flex items-center gap-2 sm:gap-6">
          <SideMenu />
          <Logo className="max-sm:hidden" />
          <MainNav />
        </div>
        <div className="flex items-center gap-1">
          <RegionMenu region={shown} regions={regions} onChange={changeRegion} />
          <LanguageMenu lng={lng} onChange={changeLanguage} />
          <Hint label={t('theme.toggle')}>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t('theme.toggle')}
              onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
            >
              <Sun className="hidden dark:block" />
              <Moon className="dark:hidden" />
            </Button>
          </Hint>
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
