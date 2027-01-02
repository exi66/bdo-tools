'use client';

// The button that brings a replay up. The player itself and its libraries are loaded only then.
import { PlayIcon } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { MatchTrack } from '@/lib/api/schemas';
import { toastError } from '@/lib/toast';
import type { PlaybackProps } from './replay/playback';

// It reads what the browser has kept as soon as it is made.
const Playback = dynamic(() => import('./replay/playback').then((m) => m.Playback), {
  ssr: false,
  loading: () => <Spinner className="mx-auto my-8" />,
});

type Props = Omit<PlaybackProps, 'track'> & { apiUrl: string; matchId: number };

export function ReplayPlayer(props: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [track, setTrack] = useState<MatchTrack['data']>();

  useEffect(() => {
    if (!open || track) return;
    const load = async () => {
      const response = await fetch(`${props.apiUrl}/match_tracks?match_id=eq.${props.matchId}`);
      if (!response.ok) throw new Error(`match_tracks: HTTP ${response.status}`);
      const [row] = MatchTrack.array().parse(await response.json());
      setTrack(row!.data);
    };
    load().catch(() => {
      setOpen(false);
      toastError(t('common.error'));
    });
  }, [open, track, props.apiUrl, props.matchId, t]);

  return (
    <section className="flex scroll-mt-18 flex-col gap-2">
      <h2 className="font-medium">{t('match.replay')}</h2>
      {track ? (
        <div className="border bg-card p-3 text-card-foreground">
          <Playback {...props} track={track} />
        </div>
      ) : (
        <Button variant="outline" className="w-full" onClick={() => setOpen(true)} disabled={open}>
          {open ? <Spinner /> : <PlayIcon />}
          {t('match.watch')}
        </Button>
      )}
    </section>
  );
}
