'use client';

// The replays the user keeps, to get back to them and to make room for others.
import { DownloadIcon, XIcon } from 'lucide-react';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from '@/components/link';
import { LocalTime } from '@/components/local-time';
import { Panel } from '@/components/panel';
import { useSession } from '@/components/session';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/components/use-language';
import { useLoad } from '@/components/use-load';
import { FavoriteReplays as Kept } from '@/lib/api/schemas';
import { useAttempt } from '@/lib/attempt';
import { call, getJson } from '@/lib/auth';

export function FavoriteReplays() {
  const { t } = useTranslation();
  const lng = useLanguage();
  const { authUrl } = useSession();
  const attempt = useAttempt();
  const load = useCallback(() => getJson(authUrl, '/api/me/replays', Kept), [authUrl]);
  const [data, reload] = useLoad(load);
  if (!data?.replays.length) return null;

  const remove = async (matchId: number) => {
    await attempt(() => call(authUrl, `/api/me/replays/${matchId}`, 'DELETE'));
    await reload();
  };

  return (
    <Panel title={`${t('account.replays')} ${data.replays.length}/${data.limit}`}>
      {data.replays.map((r) => (
        <div key={r.matchId} className="flex items-center gap-3 border-b px-3 py-2 last:border-b-0">
          <Link href={`/solare/match/${r.matchId}`} className="font-medium hover:underline">
            {t('match.title')} #{r.matchId}
          </Link>
          <span className="tabular-nums">
            {r.scoreTeam0}:{r.scoreTeam1}
          </span>
          <span className="text-muted-foreground">{r.region}</span>
          <span className="ml-auto text-muted-foreground">
            {r.playedAt && <LocalTime value={r.playedAt} lng={lng} />}
          </span>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={t('match.download')}
            nativeButton={false}
            render={<a href={`${authUrl}/api/replays/${r.matchId}/file`} />}
          >
            <DownloadIcon />
          </Button>
          <Button variant="ghost" size="icon-xs" aria-label={t('match.unfavorite')} onClick={() => remove(r.matchId)}>
            <XIcon />
          </Button>
        </div>
      ))}
    </Panel>
  );
}
