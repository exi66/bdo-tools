'use client';

import { useCallback, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { Menu, Moon, Sun } from 'lucide-react';
import { useTheme } from '@/components/theme-provider';
import { LanguageMenu } from '@/components/language-menu';
import { Hint } from '@/components/hint';
import { UserMenu } from '@/components/user-menu';
import { SolareIcon } from '@/components/solare-icon';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { isLanguage, LANGUAGE_KEY, type Language } from '@/lib/i18n';

const NAV = [
  { href: '/', key: 'nav.leaderboard' },
  { href: '/classes', key: 'nav.classes' },
] as const;

export function Header({ lng, authUrl }: { lng: Language; authUrl: string }) {
  const { t } = useTranslation();
  const { setTheme } = useTheme();
  const router = useRouter();
  const pathname = usePathname();

  const applyLanguage = useCallback(
    (language: Language) => {
      document.cookie = `${LANGUAGE_KEY}=${language}; path=/; max-age=31536000; samesite=lax`;
      document.documentElement.lang = language;
      router.refresh();
    },
    [router],
  );

  // A choice made in another exi.moe project is in localStorage, which the server cannot read.
  useEffect(() => {
    const saved = localStorage.getItem(LANGUAGE_KEY);
    if (isLanguage(saved) && saved !== lng) applyLanguage(saved);
  }, [lng, applyLanguage]);

  return (
    <header className="sticky top-0 z-40 flex items-center gap-2 border-b bg-card px-3 py-2 sm:gap-4">
      {/* On a phone the sections do not fit beside the rest, so they go into a menu. */}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          render={<Button variant="ghost" size="icon" className="sm:hidden" aria-label={t('nav.menu')} />}
        >
          <Menu />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-48">
          {NAV.map(({ href, key }) => (
            <DropdownMenuItem
              key={href}
              render={<Link href={href} aria-current={pathname === href ? 'page' : undefined} />}
              className="aria-[current=page]:bg-muted"
            >
              {t(key)}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <Link href="/" aria-label={t('app.title')}>
        <SolareIcon aria-hidden className="size-7" />
      </Link>
      <nav className="flex gap-1 max-sm:hidden">
        {NAV.map(({ href, key }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={buttonVariants({ variant: active ? 'secondary' : 'ghost', size: 'sm' })}
            >
              {/* The button spaces letters out, after the last one too, which pushes the word left. */}
              <span className="-mr-[0.1em]">{t(key)}</span>
            </Link>
          );
        })}
      </nav>
      <div className="ml-auto flex items-center gap-1">
        <LanguageMenu
          lng={lng}
          onChange={(language) => {
            localStorage.setItem(LANGUAGE_KEY, language);
            applyLanguage(language);
          }}
        />
        <Hint label={t('theme.toggle')}>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('theme.toggle')}
            onClick={() => setTheme(document.documentElement.classList.contains('dark') ? 'light' : 'dark')}
          >
            <Sun className="hidden dark:block" />
            <Moon className="dark:hidden" />
          </Button>
        </Hint>
        <UserMenu authUrl={authUrl} />
      </div>
    </header>
  );
}
