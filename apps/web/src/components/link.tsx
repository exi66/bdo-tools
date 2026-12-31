'use client';

import NextLink from 'next/link';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { languagePath } from '@/lib/i18n';

/** A link within the site: it keeps the language of the current page. */
export function Link({ href, ...props }: Omit<ComponentProps<typeof NextLink>, 'href'> & { href: string }) {
  const { i18n } = useTranslation();
  return <NextLink {...props} href={languagePath(i18n.language, href)} />;
}
