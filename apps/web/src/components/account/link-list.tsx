'use client';

import NextLink from 'next/link';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import { bodyClass, headClass, Panel } from '@/components/panel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { Link } from '@/lib/auth';

const COLUMNS = 'grid-cols-[4rem_minmax(8rem,1fr)_12rem_7rem]';

/** The user's own links, confirmed or waiting. */
export function LinkList({ links, onRemove }: { links: z.infer<typeof Link>[]; onRemove: (region: string) => void }) {
  const { t } = useTranslation();
  return (
    <Panel title={t('account.links')} className="min-w-144">
      <div className={headClass(COLUMNS)}>
        <span className="text-left">{t('common.region')}</span>
        <span className="text-left">{t('common.player')}</span>
        <span className="text-left">{t('account.status')}</span>
        <span />
      </div>
      {links.map((link) => (
        <div key={link.region} className={bodyClass(COLUMNS)}>
          <span className="text-left">{link.region}</span>
          <NextLink href={`/player/${link.region}/${link.userNo}`} className="text-left font-medium hover:underline">
            {link.nickname}
          </NextLink>
          <span className="text-left">
            <Badge variant={link.verified ? 'default' : 'secondary'}>
              {t(link.verified ? 'account.verified' : 'account.pending')}
            </Badge>
          </span>
          <span>
            <Button variant="ghost" size="sm" onClick={() => onRemove(link.region)}>
              {t('account.remove')}
            </Button>
          </span>
        </div>
      ))}
    </Panel>
  );
}
