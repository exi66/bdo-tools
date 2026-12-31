'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import { LocalTime } from '@/components/local-time';
import { bodyClass, headClass, Panel } from '@/components/panel';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { AdminSeasons } from '@/lib/api/schemas';
import { call } from '@/lib/auth';
import { isLanguage } from '@/lib/i18n';
import { toastError } from '@/lib/toast';
import { cn } from '@/lib/utils';

type Data = z.infer<typeof AdminSeasons>;
type Season = Data['seasons'][number];

// On a phone a season is a block: who and what on top, the period and the buttons under it.
const COLUMNS = 'grid-cols-2 gap-y-2 sm:grid-cols-[4rem_minmax(8rem,1fr)_7rem_11rem_11rem_16rem] sm:gap-y-0';

const EMPTY = { id: 0, region: '', name: '', type: '', startsAt: '', endsAt: '' };

/** The value of a `datetime-local` field, which is in the browser's own time. */
const toField = (iso: string) => {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

export function AdminSeasonList({ authUrl }: { authUrl: string }) {
  const { t, i18n } = useTranslation();
  const lng = isLanguage(i18n.language) ? i18n.language : 'ru';
  const [data, setData] = useState<Data>();
  // The fields of the form; a non-zero id means that season is being changed.
  const [form, setForm] = useState(EMPTY);
  // The season whose removal waits for a second click.
  const [removing, setRemoving] = useState(0);

  const load = useCallback(async () => {
    try {
      const response = await call(authUrl, '/api/admin/seasons');
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      setData(AdminSeasons.parse(await response.json()));
    } catch {
      toastError(t('common.error'));
    }
  }, [authUrl, t]);
  useEffect(() => void load(), [load]);

  const region = form.region || (data?.regions[0] ?? '');
  const type = form.type || (data?.types[0] ?? '');
  const typeName = (code: string) => t(`seasonTypes.${code}`, code);

  /** Sends a change; true when it was made. */
  const send = async (path: string, method: string, body?: unknown) => {
    try {
      const response = await call(authUrl, `/api/admin/seasons${path}`, method, body);
      if (response.status === 409) {
        const { error } = (await response.json()) as { error: string };
        toastError(t(error === 'name' ? 'admin.seasonName' : 'admin.seasonOverlap'));
      } else if (!response.ok) toastError(t('account.failed'));
      await load();
      return response.ok;
    } catch {
      toastError(t('account.failed'));
      return false;
    }
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const startsAt = new Date(form.startsAt);
    const endsAt = new Date(form.endsAt);
    if (!(startsAt < endsAt)) return toastError(t('admin.seasonDates'));
    const season = { region, type, name: form.name, startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString() };
    if (await send(form.id ? `/${form.id}` : '', form.id ? 'PUT' : 'POST', season)) setForm(EMPTY);
  };

  const edit = (season: Season) =>
    setForm({ ...season, startsAt: toField(season.startsAt), endsAt: toField(season.endsAt) });

  const remove = async (season: Season) => {
    if (removing !== season.id) return setRemoving(season.id);
    setRemoving(0);
    if ((await send(`/${season.id}`, 'DELETE')) && form.id === season.id) setForm(EMPTY);
  };

  const field = (label: string) => <span className="text-xs text-muted-foreground">{label}</span>;

  return (
    <Panel title={t('admin.seasons')} className="min-w-0">
      <form onSubmit={save} className="flex flex-wrap items-end gap-x-4 gap-y-3 border-b bg-muted px-3 py-3">
        <label className="flex flex-col">
          {field(t('common.region'))}
          <NativeSelect value={region} onChange={(e) => setForm({ ...form, region: e.target.value })}>
            {data?.regions.map((code) => (
              <NativeSelectOption key={code} value={code}>
                {code}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </label>
        <label className="flex min-w-40 flex-1 flex-col">
          {field(t('admin.name'))}
          <Input
            required
            maxLength={100}
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </label>
        <label className="flex flex-col">
          {field(t('admin.type'))}
          <NativeSelect value={type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
            {data?.types.map((code) => (
              <NativeSelectOption key={code} value={code}>
                {typeName(code)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </label>
        {(['startsAt', 'endsAt'] as const).map((key) => (
          <label key={key} className="flex flex-col">
            {field(t(`admin.${key}`))}
            <Input
              type="datetime-local"
              required
              value={form[key]}
              onChange={(e) => setForm({ ...form, [key]: e.target.value })}
            />
          </label>
        ))}
        <div className="flex gap-2">
          <Button type="submit" size="sm" disabled={!data?.regions.length}>
            {t(form.id ? 'admin.save' : 'admin.create')}
          </Button>
          {form.id !== 0 && (
            <Button type="button" size="sm" variant="ghost" onClick={() => setForm(EMPTY)}>
              {t('admin.cancel')}
            </Button>
          )}
        </div>
      </form>
      <div className={cn(headClass(COLUMNS), 'max-sm:hidden')}>
        <span className="text-left">{t('common.region')}</span>
        <span className="text-left">{t('admin.name')}</span>
        <span className="text-left">{t('admin.type')}</span>
        <span>{t('admin.startsAt')}</span>
        <span>{t('admin.endsAt')}</span>
        <span />
      </div>
      {data?.seasons.length === 0 && <p className="px-3 py-2.5 text-muted-foreground">{t('common.empty')}</p>}
      {data?.seasons.map((season) => (
        <div key={season.id} className={cn(bodyClass(COLUMNS), form.id === season.id && 'bg-foreground/10')}>
          <span className="text-left">{season.region}</span>
          <span className="truncate font-medium max-sm:text-right sm:text-left">{season.name}</span>
          <span className="text-left max-sm:col-span-2">{typeName(season.type)}</span>
          <span className="text-left sm:text-right">
            <LocalTime value={season.startsAt} lng={lng} />
          </span>
          <span>
            <LocalTime value={season.endsAt} lng={lng} />
          </span>
          <span className="flex justify-end gap-2 max-sm:col-span-2">
            <Button size="sm" variant="ghost" onClick={() => edit(season)}>
              {t('admin.edit')}
            </Button>
            <Button size="sm" variant="destructive" onClick={() => remove(season)} onBlur={() => setRemoving(0)}>
              {t(removing === season.id ? 'admin.sure' : 'admin.delete')}
            </Button>
          </span>
        </div>
      ))}
    </Panel>
  );
}
