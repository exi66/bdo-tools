'use client';

import { usePathname } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { Link } from '@/components/link';
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from '@/components/ui/navigation-menu';
import { stripLanguage } from '@/lib/i18n';
import { withMapId } from '@/lib/map-path';
import { stripRegion } from '@/lib/region';
import { cn } from '@/lib/utils';

/** The tools and their pages. */
const NAV = [
  {
    href: '/solare',
    title: 'nav.solare',
    pages: [
      { href: '/solare', title: 'nav.leaderboard', text: 'solare.top' },
      { href: '/solare/classes', title: 'nav.classes', text: 'solare.classes' },
      { href: '/solare/me', title: 'nav.myPlayer', text: 'solare.me' },
    ],
  },
  {
    href: '/sieges',
    title: 'nav.sieges',
    pages: [
      { href: '/sieges', title: 'nav.overview', text: 'sieges.description' },
      { href: '/sieges/map', title: 'nav.map', text: 'sieges.map' },
    ],
  },
  {
    href: '/umaru',
    title: 'nav.umaru',
    pages: [
      { href: '/umaru', title: 'nav.home', text: 'umaru.menuHome' },
      { href: '/umaru/settings', title: 'nav.settings', text: 'umaru.menuSettings' },
    ],
  },
] as const;

/** A tool stays marked on all of its pages. */
const within = (page: string, href: string) => page === href || page.startsWith(`${href}/`);

const toolClass = (active: boolean) => cn('bg-transparent text-muted-foreground', active && 'text-foreground');

/** The menu of the header: a tool opens the list of its pages. */
export function MainNav() {
  const { t } = useTranslation();
  const page = withMapId(stripRegion(stripLanguage(usePathname())), null);
  return (
    <NavigationMenu className="max-sm:hidden">
      <NavigationMenuList>
        {NAV.map((tool) => (
          <NavigationMenuItem key={tool.href}>
            <NavigationMenuTrigger className={toolClass(within(page, tool.href))}>
              {t(tool.title)}
            </NavigationMenuTrigger>
            <NavigationMenuContent>
              <ul className="flex w-72 flex-col">
                {tool.pages.map((item) => (
                  <li key={item.href}>
                    <NavigationMenuLink
                      closeOnClick
                      active={page === item.href}
                      render={<Link href={item.href} />}
                      className="flex-col items-start gap-1"
                    >
                      <span className="font-medium">{t(item.title)}</span>
                      <span className="text-xs text-muted-foreground">{t(item.text)}</span>
                    </NavigationMenuLink>
                  </li>
                ))}
              </ul>
            </NavigationMenuContent>
          </NavigationMenuItem>
        ))}
      </NavigationMenuList>
    </NavigationMenu>
  );
}

/** The same in the panel of a phone, with every list open. */
export function SideNav({ onNavigate }: { onNavigate: () => void }) {
  const { t } = useTranslation();
  const page = withMapId(stripRegion(stripLanguage(usePathname())), null);
  const link = (href: string, label: string, className?: string) => (
    <Link
      key={href}
      href={href}
      onClick={onNavigate}
      aria-current={page === href ? 'page' : undefined}
      className={cn('text-muted-foreground', page === href && 'font-semibold text-foreground', className)}
    >
      {label}
    </Link>
  );
  return (
    <nav className="flex flex-col gap-4 overflow-y-auto p-4 text-sm font-medium">
      {NAV.map((tool) => (
        <div key={tool.href} className="flex flex-col gap-3">
          {link(tool.href, t(tool.title), 'text-foreground')}
          {tool.pages
            .filter((item) => item.title !== 'nav.overview' && item.title !== 'nav.home')
            .map((item) => link(item.href, t(item.title), 'pl-4'))}
        </div>
      ))}
    </nav>
  );
}
