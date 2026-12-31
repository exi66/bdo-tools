'use client';

import { playerPath } from '@/lib/region';
import { useCallback } from 'react';
import { Link as NextLink } from '@/components/link';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { Missing } from '@/components/missing';
import { bodyClass, headClass, Panel, EmptyRow } from '@/components/panel';
import { UserAvatar } from '@/components/user-avatar';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAttempt } from '@/lib/attempt';
import { useSession } from '@/components/session';
import { useLoad } from '@/components/use-load';
import { call, getJson, Link } from '@/lib/auth';

type LinkRow = z.infer<typeof Link>;

const Links = z.object({ links: z.array(Link) });

/** A table of links: `query` selects them in the admin API, `title` and `empty` are message keys. */
export type LinkSection = {
  title: 'admin.title' | 'admin.linked' | 'admin.playerLink';
  empty: 'common.empty' | 'admin.notLinked';
  query: string;
};

// On a phone a link is a block: who and whom on top, the buttons under them.
const PHONE = 'grid-cols-[minmax(0,1fr)_auto] gap-y-2';
const COLUMNS = `${PHONE} sm:grid-cols-[4rem_minmax(15rem,1fr)_minmax(8rem,1fr)_16rem] sm:gap-y-0`;
const STATUS_COLUMNS = `${PHONE} sm:grid-cols-[4rem_minmax(15rem,1fr)_minmax(7rem,1fr)_12rem_16rem] sm:gap-y-0`;

export function AdminLinks({ sections, withStatus = false }: { sections: LinkSection[]; withStatus?: boolean }) {
  const { t } = useTranslation();
  const { authUrl } = useSession();
  const attempt = useAttempt();
  // A string, so that the same sections passed again do not load again.
  const queries = JSON.stringify(sections.map((section) => section.query));
  const [lists, load] = useLoad(
    useCallback(
      () =>
        Promise.all(
          (JSON.parse(queries) as string[]).map(
            async (query) => (await getJson(authUrl, `/api/admin/links?${query}`, Links)).links,
          ),
        ),
      [authUrl, queries],
    ),
  );

  const act = async (link: LinkRow, verify: boolean) => {
    const path = `/api/admin/links/${link.userId}/${link.region}`;
    await attempt(() => call(authUrl, verify ? `${path}/verify` : path, verify ? 'POST' : 'DELETE'));
    await load();
  };

  const columns = withStatus ? STATUS_COLUMNS : COLUMNS;
  return sections.map((section, i) => (
    <Panel key={section.query} title={t(section.title)} className="min-w-0 sm:min-w-196">
      <div className={cn(headClass(columns), 'max-sm:hidden')}>
        <span className="text-left">{t('common.region')}</span>
        <span className="text-left">Discord</span>
        <span className="text-left">{t('common.player')}</span>
        {withStatus && <span className="text-left">{t('account.status')}</span>}
        <span />
      </div>
      {lists?.[i]?.length === 0 && <EmptyRow>{t(section.empty)}</EmptyRow>}
      {lists?.[i]?.map((link) => (
        <div key={`${link.userId}/${link.region}`} className={bodyClass(columns)}>
          <span className="text-left max-sm:hidden">{link.region}</span>
          <span className="flex min-w-0 items-center gap-3 text-left">
            <UserAvatar name={link.name} image={link.image} size="lg" />
            <span className="min-w-0">
              <span className="block truncate font-medium">{link.name}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {link.username ? `@${link.username}` : <Missing />}
              </span>
              <span className="block text-xs text-muted-foreground">ID {link.discordId}</span>
            </span>
          </span>
          <span className="text-right sm:text-left">
            <NextLink href={playerPath(link.region, link.userNo)} className="font-medium hover:underline">
              {link.nickname}
            </NextLink>
            <span className="block text-xs text-muted-foreground sm:hidden">{link.region}</span>
          </span>
          {withStatus && (
            <span className="text-left">
              <Badge variant={link.verified ? 'default' : 'secondary'}>
                {t(link.verified ? 'account.verified' : 'account.pending')}
              </Badge>
            </span>
          )}
          <span className={cn('flex justify-end gap-2', !withStatus && 'max-sm:col-span-2')}>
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
