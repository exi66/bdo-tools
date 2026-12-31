'use client';

import { useCallback, useEffect, useState } from 'react';
import NextLink from 'next/link';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { Missing } from '@/components/missing';
import { bodyClass, headClass, Panel } from '@/components/panel';
import { UserAvatar } from '@/components/user-avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAttempt } from '@/lib/attempt';
import { call, Link } from '@/lib/auth';
import { toastError } from '@/lib/toast';

type LinkRow = z.infer<typeof Link>;

/** A table of links: `query` selects them in the admin API, `title` and `empty` are message keys. */
export type LinkSection = {
  title: 'admin.title' | 'admin.linked' | 'admin.playerLink';
  empty: 'common.empty' | 'admin.notLinked';
  query: string;
};

const COLUMNS = 'grid-cols-[4rem_minmax(15rem,1fr)_minmax(8rem,1fr)_16rem]';
const STATUS_COLUMNS = 'grid-cols-[4rem_minmax(15rem,1fr)_minmax(7rem,1fr)_12rem_16rem]';

export function AdminLinks({
  authUrl,
  sections,
  withStatus = false,
}: {
  authUrl: string;
  sections: LinkSection[];
  withStatus?: boolean;
}) {
  const { t } = useTranslation();
  const attempt = useAttempt();
  const [lists, setLists] = useState<LinkRow[][]>([]);
  // A string, so that the same sections passed again do not load again.
  const queries = JSON.stringify(sections.map((section) => section.query));

  const load = useCallback(async () => {
    try {
      const next = await Promise.all(
        (JSON.parse(queries) as string[]).map(async (query) => {
          const response = await call(authUrl, `/api/admin/links?${query}`);
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          return z.object({ links: z.array(Link) }).parse(await response.json()).links;
        }),
      );
      setLists(next);
    } catch {
      toastError(t('common.error'));
    }
  }, [authUrl, queries, t]);
  useEffect(() => void load(), [load]);

  const act = async (link: LinkRow, verify: boolean) => {
    const path = `/api/admin/links/${link.userId}/${link.region}`;
    await attempt(() => call(authUrl, verify ? `${path}/verify` : path, verify ? 'POST' : 'DELETE'));
    await load();
  };

  const columns = withStatus ? STATUS_COLUMNS : COLUMNS;
  return sections.map((section, i) => (
    <Panel key={section.query} title={t(section.title)} className="min-w-196">
      <div className={headClass(columns)}>
        <span className="text-left">{t('common.region')}</span>
        <span className="text-left">Discord</span>
        <span className="text-left">{t('common.player')}</span>
        {withStatus && <span className="text-left">{t('account.status')}</span>}
        <span />
      </div>
      {lists[i]?.length === 0 && <p className="px-3 py-2.5 text-muted-foreground">{t(section.empty)}</p>}
      {lists[i]?.map((link) => (
        <div key={`${link.userId}/${link.region}`} className={bodyClass(columns)}>
          <span className="text-left">{link.region}</span>
          <span className="flex items-center gap-3 text-left">
            <UserAvatar name={link.name} image={link.image} size="lg" />
            <span className="min-w-0">
              <span className="block truncate font-medium">{link.name}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {link.username ? `@${link.username}` : <Missing />}
              </span>
              <span className="block text-xs text-muted-foreground">ID {link.discordId}</span>
            </span>
          </span>
          <NextLink href={`/player/${link.region}/${link.userNo}`} className="text-left font-medium hover:underline">
            {link.nickname}
          </NextLink>
          {withStatus && (
            <span className="text-left">
              <Badge variant={link.verified ? 'default' : 'secondary'}>
                {t(link.verified ? 'account.verified' : 'account.pending')}
              </Badge>
            </span>
          )}
          <span className="flex justify-end gap-2">
            {!link.verified && (
              <Button size="sm" onClick={() => act(link, true)}>
                {t('admin.verify')}
              </Button>
            )}
            <Button size="sm" variant="destructive" onClick={() => act(link, false)}>
              {t(link.verified ? 'account.remove' : 'admin.reject')}
            </Button>
          </span>
        </div>
      ))}
    </Panel>
  ));
}
