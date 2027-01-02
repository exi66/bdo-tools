'use client';

// The replay file of a match: to download, and while it is kept here, to keep among one's favourites.
import { DownloadIcon, StarIcon } from 'lucide-react';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Hint } from '@/components/hint';
import { LocalTime } from '@/components/local-time';
import { useSession } from '@/components/session';
import { Button } from '@/components/ui/button';
import { ButtonGroup } from '@/components/ui/button-group';
import { useLoad } from '@/components/use-load';
import { useLanguage } from '@/components/use-language';
import { ReplayFile as Kept } from '@/lib/api/schemas';
import { call, getJson } from '@/lib/auth';
import { toastError, toastInfo } from '@/lib/toast';
import { cn } from '@/lib/utils';

export function ReplayFile({ matchId }: { matchId: number }) {
  const { t } = useTranslation();
  const lng = useLanguage();
  const { authUrl, session } = useSession();
  const [sending, setSending] = useState(false);
  const load = useCallback(() => getJson(authUrl, `/api/replays/${matchId}`, Kept), [authUrl, matchId]);
  const [data, reload] = useLoad(load);
  if (!data?.available) return null;

  const favorite = async () => {
    if (session.state !== 'user') return toastInfo(t('match.signInToKeep'));
    setSending(true);
    try {
      const response = await call(authUrl, `/api/me/replays/${matchId}`, data.favorite ? 'DELETE' : 'PUT');
      if (response.status === 409) return toastError(t('match.favoritesFull'));
      if (response.status === 410) return toastError(t('match.queueGone'));
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
    } catch {
      toastError(t('common.error'));
    } finally {
      setSending(false);
      await reload();
    }
  };

  // Split like one button: the file, and a star beside it while the file is here to be kept.
  const download = (
    <Button
      variant="outline"
      size="sm"
      nativeButton={false}
      render={<a href={`${authUrl}/api/replays/${matchId}/file`} />}
    >
      <DownloadIcon />
      {t('match.download')}
    </Button>
  );
  const label = t(data.favorite ? 'match.unfavorite' : 'match.favorite');

  return (
    // As far from the header as the breadcrumbs beside it.
    <ButtonGroup className="ml-auto pt-6">
      {data.saved ? (
        <>
          <Hint
            label={
              data.until ? (
                <>
                  {t('match.keptUntil')} <LocalTime value={data.until} lng={lng} />
                </>
              ) : (
                t('match.keptForGood')
              )
            }
          >
            {download}
          </Hint>
          <Hint label={label}>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label={label}
              aria-pressed={data.favorite}
              disabled={sending}
              onClick={favorite}
            >
              <StarIcon className={cn(data.favorite && 'fill-current')} />
            </Button>
          </Hint>
        </>
      ) : (
        download
      )}
    </ButtonGroup>
  );
}
