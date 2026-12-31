'use client';

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import { CopyButton } from '@/components/copy-button';
import { LocalTime, RelativeTime } from '@/components/local-time';
import { bodyClass, headClass, Panel, EmptyRow } from '@/components/panel';
import { UmaruMarket } from '@/lib/api/schemas';
import { useSession } from '@/components/session';
import { useLanguage } from '@/components/use-language';
import { getJson } from '@/lib/auth';
import { toastError } from '@/lib/toast';

// On a phone the time goes under the name.
const COLUMNS = 'grid-cols-[2.5rem_minmax(0,1fr)_auto] sm:grid-cols-[3rem_minmax(8rem,1fr)_10rem_11rem]';

/** The queue and the coupons as the bot saw them last, asked again every minute. */
export function Market() {
  const { t } = useTranslation();
  const lng = useLanguage();
  const { authUrl } = useSession();
  const [market, setMarket] = useState<z.infer<typeof UmaruMarket> | null>(null);

  useEffect(() => {
    let gone = false;
    const load = async () => {
      try {
        const parsed = await getJson(authUrl, '/api/umaru/market', UmaruMarket);
        if (!gone) setMarket(parsed);
      } catch {
        if (!gone) toastError(t('common.error'));
      }
    };
    void load();
    const timer = setInterval(load, 60_000);
    return () => {
      gone = true;
      clearInterval(timer);
    };
  }, [authUrl, t]);

  if (!market) return null;
  const { queue, coupons } = market;

  const listed = (time: number) => <RelativeTime value={new Date(time).toISOString()} lng={lng} />;

  const updated = (value: string) => (
    <>
      {t('umaru.updated')} <LocalTime value={value} lng={lng} />
    </>
  );

  return (
    <>
      <Panel title={t('umaru.queue')} note={queue && updated(queue.updatedAt)} className="min-w-0">
        <div className={headClass(COLUMNS)}>
          <span className="text-left">{t('umaru.level')}</span>
          <span className="text-left">{t('umaru.item')}</span>
          <span>{t('umaru.price')}</span>
          <span className="max-sm:hidden">{t('umaru.listedAt')}</span>
        </div>
        {queue?.data.length ? (
          queue.data.map((lot) => (
            <div key={lot.key} className={bodyClass(COLUMNS)}>
              <span className="text-left">{lot.lvl}</span>
              <span className="text-left">
                {lot.name}
                <span className="block text-xs text-muted-foreground sm:hidden">{listed(lot.time)}</span>
              </span>
              <span>{lot.price.toLocaleString(lng)}</span>
              <span className="max-sm:hidden">{listed(lot.time)}</span>
            </div>
          ))
        ) : (
          <EmptyRow>{t('umaru.queueEmpty')}</EmptyRow>
        )}
      </Panel>

      <Panel title={t('umaru.coupons')} note={coupons && updated(coupons.updatedAt)} className="min-w-0">
        {coupons?.data.length ? (
          coupons.data.map((code) => (
            <div
              key={code}
              className="flex items-center justify-between gap-2 border-b px-3 py-1 last:border-b-0 hover:bg-foreground/5"
            >
              <code>{code}</code>
              <CopyButton text={code} label={t('umaru.copy')} message={t('umaru.copied')} />
            </div>
          ))
        ) : (
          <EmptyRow>{t('umaru.noCoupons')}</EmptyRow>
        )}
      </Panel>
    </>
  );
}
