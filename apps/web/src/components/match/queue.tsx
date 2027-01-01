'use client';

// For a match with no replay: puts it in the queue of the workers, for those who may, and waits for it.
import { ListPlusIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSession } from '@/components/session';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { ReplayJob } from '@/lib/api/schemas';
import { call, getJson } from '@/lib/auth';
import { toastError, toastInfo, toastSuccess } from '@/lib/toast';

const POLL_MS = 5000;

export function ReplayQueue({ matchId }: { matchId: number }) {
  const { session } = useSession();
  const allowed = session.state === 'user' && session.me.permissions.includes('replays.queue');
  return allowed ? <Queue matchId={matchId} /> : null;
}

function Queue({ matchId }: { matchId: number }) {
  const { t } = useTranslation();
  const { authUrl } = useSession();
  const router = useRouter();
  const [state, setState] = useState<ReplayJob['state']>();
  const [sending, setSending] = useState(false);
  const path = `/api/admin/replays/${matchId}`;
  const waiting = state === 'queued';

  // Already in the queue when the page was opened, or put there since.
  useEffect(() => {
    const look = () =>
      void getJson(authUrl, path, ReplayJob).then(
        (job) => setState(job.state),
        () => toastError(t('common.error')),
      );
    look();
    if (!waiting) return;
    const timer = setInterval(look, POLL_MS);
    return () => clearInterval(timer);
  }, [authUrl, path, waiting, t]);
  // The page is made again once the replay is there.
  useEffect(() => {
    if (state === 'done') router.refresh();
  }, [state, router]);

  const queue = async () => {
    setSending(true);
    try {
      const response = await call(authUrl, path, 'POST');
      if (response.status === 409) return toastError(t('match.queueGone'));
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const answer = ReplayJob.parse(await response.json());
      if (answer.already) toastInfo(t('match.alreadyQueued'));
      else if (answer.state === 'queued') toastSuccess(t('match.queued'));
      setState(answer.state);
    } catch {
      toastError(t('common.error'));
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-medium">{t('match.replay')}</h2>
      <Button variant="outline" className="w-full" onClick={queue} disabled={sending}>
        {sending || waiting ? <Spinner /> : <ListPlusIcon />}
        {t('match.queue')}
      </Button>
    </section>
  );
}
