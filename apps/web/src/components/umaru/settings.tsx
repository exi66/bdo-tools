'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { XIcon } from 'lucide-react';
import type { z } from 'zod';
import { PageHeader } from '@/components/page-header';
import { Panel } from '@/components/panel';
import { keyOf, type CatalogItem, type SelectedItem } from '@/components/umaru/item';
import { ItemSelect } from '@/components/umaru/item-select';
import { SelectedItems } from '@/components/umaru/selected-items';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { UmaruCatalog, UmaruSettings } from '@/lib/api/schemas';
import { useAttempt } from '@/lib/attempt';
import { SignInButton, useReportUnavailable, useSession } from '@/components/session';
import { call, getJson } from '@/lib/auth';
import { toastError } from '@/lib/toast';

type Settings = z.infer<typeof UmaruSettings>;

/** What the bot tells the signed-in person about. */
export function UmaruSettingsPanel() {
  const { t } = useTranslation();
  const { session } = useSession();
  useReportUnavailable();

  return (
    <>
      <PageHeader title={t('nav.settings')} description={t('umaru.menuSettings')} />
      {session.state === 'guest' && (
        <>
          <p>{t('umaru.signInFirst')}</p>
          <SignInButton className="self-start" />
        </>
      )}
      {session.state === 'user' && <Notifications />}
    </>
  );
}

function Notifications() {
  const { t } = useTranslation();
  const { authUrl } = useSession();
  const attempt = useAttempt();
  const [saved, setSaved] = useState<Settings | null>(null);
  const [items, setItems] = useState<SelectedItem[]>([]);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    async function load() {
      try {
        const [parsed, list] = await Promise.all([
          getJson(authUrl, '/api/me/umaru', UmaruSettings),
          getJson(authUrl, '/api/umaru/items', UmaruCatalog),
        ]);
        setCatalog(list);
        setSaved(parsed);
        setItems(parsed.items);
      } catch {
        toastError(t('common.error'), { label: t('common.retry'), onClick: () => void load() });
      }
    },
    [authUrl, t],
  );
  useEffect(() => void load(), [load]);

  if (!saved) return null;

  /** The list of items on screen is left as it is: it may have changes that are not saved yet. */
  const save = async (patch: Partial<Settings>) => {
    setBusy(true);
    const response = await attempt(() => call(authUrl, '/api/me/umaru', 'PUT', patch));
    if (response?.ok) {
      const parsed = UmaruSettings.safeParse(await response.json());
      if (parsed.success) setSaved(parsed.data);
    }
    setBusy(false);
  };

  const before = new Set(saved.items.map(keyOf));
  const changed = before.size !== items.length || items.some((item) => !before.has(keyOf(item)));

  return (
    <>
      <Panel className="min-w-0">
        {(['notifyCoupons', 'notifyQueue'] as const).map((key) => (
          <label key={key} className="flex items-center justify-between gap-3 border-b px-3 py-3 last:border-b-0">
            <span>{t(`umaru.${key}`)}</span>
            <Switch checked={saved[key]} disabled={busy} onCheckedChange={(value) => void save({ [key]: value })} />
          </label>
        ))}
      </Panel>
      <h2 className="mt-2 font-medium">{t('umaru.tracked')}</h2>
      <div className="flex flex-wrap items-center gap-2 max-sm:*:first:flex-1">
        <ItemSelect catalog={catalog} value={items} onChange={setItems} disabled={busy} />
        {changed && (
          <Button
            type="button"
            variant="ghost"
            className="ml-auto px-3"
            disabled={busy}
            onClick={() => setItems(saved.items)}
          >
            {t('common.clear')}
            <XIcon />
          </Button>
        )}
        <Button
          className={changed ? undefined : 'ml-auto'}
          disabled={busy || !changed}
          onClick={() => void save({ items })}
        >
          {t('umaru.save')}
        </Button>
      </div>
      <SelectedItems catalog={catalog} value={items} onChange={setItems} disabled={busy} />
    </>
  );
}
