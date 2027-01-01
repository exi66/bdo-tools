import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { z } from 'zod';
import { mapIdIn, withMapId } from '@/lib/map-path';
import type { Current } from '@/sieges/hooks/use-board';
import { authReady, currentUser } from '@/sieges/app/cloud/client';
import { readMap, type Visibility } from '@/sieges/app/cloud/maps';
import { watchMap } from '@/sieges/app/cloud/watch';
import { flushWriter, getWriter, hasUnsaved, openWriter, type SyncError } from '@/sieges/app/cloud/writer';
import { useAuth } from '@/sieges/hooks/use-auth';
import { readUnsent } from '@/sieges/app/outbox';
import { createHistory } from '@/sieges/map/history';
import { patchHistory, rebase, type Patch } from '@/sieges/map/sync';
import { readStored, writeStored } from '@/sieges/lib/storage';

/** Открытая последней облачная карта; `null`, если последней была локальная. */
const CLOUD_KEY = 'cloud-map';
const FAILURE_SHOWN_FOR = 6000;

const linkedMap = () => mapIdIn(location.pathname);

/** With `null` for a state the router of the site learns the new address too. */
function showInAddress(id: string | null) {
  const url = new URL(location.href);
  url.pathname = withMapId(url.pathname, id);
  history.replaceState(null, '', url);
}

/** Карта, с которой начать: из ссылки или открытая в прошлый раз. */
export const rememberedCloudMap = () => linkedMap() ?? readStored(CLOUD_KEY, z.string().nullable());

/** Ссылка на карту остаётся в адресе, только пока открыта она сама. */
function dropLink(shownId: string) {
  const linked = linkedMap();
  if (linked && linked !== shownId) showInAddress(null);
}

/** Облачная сторона открытой карты: чтение, запись своих правок и слежка за чужими. */
export function useCloudMap(current: Current | null, setCurrent: Dispatch<SetStateAction<Current | null>>) {
  const user = useAuth();
  /** Читаем карту из облака. */
  const [opening, setOpening] = useState(false);
  const [openFailed, setOpenFailed] = useState(false);
  /** Изменения не доходят до сервера. */
  const [syncError, setSyncError] = useState<SyncError | null>(null);
  const request = useRef(0);
  /** Чужую карту можно только смотреть. */
  const readOnly = !!current?.cloud && current.cloud.owner !== user?.id;

  /** `false`, если прочитать не вышло: тогда остаётся то, что было. */
  const openCloud = useCallback(
    async (id: string) => {
      const started = ++request.current;
      setOpening(true);
      setOpenFailed(false);
      try {
        // Иначе прочитали бы карту без своих последних правок. Не влезшее по месту лежит в браузере и вернётся
        // на экран: карту открываем, чтобы было где удалить лишнее.
        if (!(await flushWriter(id)) && !getWriter(id)?.full) throw new Error('unsaved changes');
        await authReady();
        const map = await readMap(id);
        if (started !== request.current) return true;
        let shown = { title: map.title, board: map.board };
        if (map.owner === currentUser()?.id) {
          // Не дошедшее в прошлый раз накладывается на то, что на сервере сейчас, и отправляется.
          const unsent = await readUnsent(id).catch(() => undefined);
          if (started !== request.current) return true;
          const writer = openWriter(id, shown, map.stamps, setSyncError);
          if (unsent) {
            shown = {
              title: unsent.title === unsent.baseTitle ? map.title : unsent.title,
              board: rebase(unsent.base, unsent.board, map.board),
            };
            writer.want(shown);
          }
        }
        setSyncError(null);
        setCurrent({
          id,
          title: shown.title,
          created: 0,
          history: createHistory(shown.board),
          cloud: { owner: map.owner, visibility: map.visibility },
        });
        writeStored(CLOUD_KEY, id);
        dropLink(id);
        return true;
      } catch {
        if (started === request.current) setOpenFailed(true);
        return false;
      } finally {
        if (started === request.current) setOpening(false);
      }
    },
    [setCurrent],
  );

  /** Открыта локальная карта: начатое чтение облачной больше не нужно. */
  const leaveCloud = useCallback((shownId: string) => {
    request.current++;
    setOpening(false);
    setSyncError(null);
    writeStored(CLOUD_KEY, null);
    dropLink(shownId);
  }, []);

  useEffect(() => {
    if (!current?.cloud || readOnly) return;
    getWriter(current.id)?.want({ title: current.title, board: current.history.present });
  }, [current, readOnly]);

  // Открытая карта, доступная по ссылке, всегда в адресе: его можно просто скопировать и отправить.
  // `null` — карта закрыта для всех, `undefined` — открыта не облачная.
  const linkId = current?.cloud ? (current.cloud.visibility === 'private' ? null : current.id) : undefined;
  useEffect(() => {
    if (linkId !== undefined) showInAddress(linkId);
  }, [linkId]);

  const watchedId = current?.cloud ? current.id : undefined;
  useEffect(() => {
    if (!watchedId) return;
    const update = (change: (c: Current) => Current) =>
      setCurrent((c) => (c?.cloud && c.id === watchedId ? change(c) : c));
    const patch = (patches: Patch[]) => update((c) => ({ ...c, history: patchHistory(c.history, patches) }));
    // У своей карты чужие изменения (с другого устройства) пропускает запись: незаписанное здесь важнее.
    const writer = readOnly ? undefined : getWriter(watchedId);
    return watchMap(watchedId, {
      object: (id, item, stamp) => {
        const change = writer ? writer.remote(id, item, stamp) : { id, item, added: true };
        if (change) patch([change]);
      },
      reading: () => {
        const since = writer?.mark() ?? 0;
        return ({ board, stamps }) => {
          if (writer) patch(writer.reconcile(board, stamps, since));
          else update((c) => ({ ...c, history: { ...c.history, present: board } }));
        };
      },
      map: ({ title, visibility }, stamp) => {
        const renamed = writer ? writer.remoteTitle(title, stamp) : true;
        update((c) => ({ ...c, title: renamed ? title : c.title, cloud: { ...c.cloud!, visibility } }));
      },
    });
  }, [watchedId, readOnly, setCurrent]);

  useEffect(() => {
    if (!openFailed) return;
    const timer = setTimeout(() => setOpenFailed(false), FAILURE_SHOWN_FOR);
    return () => clearTimeout(timer);
  }, [openFailed]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => hasUnsaved() && e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  const setVisibility = (visibility: Visibility) =>
    setCurrent((c) => (c?.cloud ? { ...c, cloud: { ...c.cloud, visibility } } : c));

  return { readOnly, opening, openFailed, syncError, openCloud, leaveCloud, setVisibility };
}
