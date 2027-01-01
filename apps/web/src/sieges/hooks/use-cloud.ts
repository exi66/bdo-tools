import type { Board } from '@/sieges/types/map';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { useBoard } from '@/sieges/hooks/use-board';
import { useAuth } from '@/sieges/hooks/use-auth';
import { currentUser, refreshAuth, RequestError, signIn, signOut } from '@/sieges/app/cloud/client';
import { dropUnsent } from '@/sieges/app/outbox';
import { MissingImageError, loadImage, requireImage } from '@/sieges/app/cloud/images';
import {
  deleteMap,
  listMaps,
  mapLink,
  readMap,
  setVisibility,
  uploadMap,
  type CloudMap,
  type Space,
  type Visibility,
} from '@/sieges/app/cloud/maps';
import { closeAll, closeWriter, flushAll, flushWriter } from '@/sieges/app/cloud/writer';
import { EMPTY_BOARD, mergeBoards } from '@/sieges/map/board';

export type CloudError =
  | 'cloud.login_error'
  | 'cloud.list_error'
  | 'cloud.upload_error'
  | 'cloud.limit'
  | 'cloud.full'
  | 'cloud.error'
  | 'cloud.copy_error'
  | 'cloud.image_error'
  | 'cloud.unsaved';

/** Почему не вышло перенести или скопировать: известные причины называем. */
function reason(error: unknown, otherwise: CloudError): CloudError {
  if (error instanceof MissingImageError) return 'cloud.image_error';
  const code = error instanceof RequestError ? error.code : '';
  return code === 'limit' || code === 'full' ? `cloud.${code}` : otherwise;
}

/** Всё, что панель «Мои карты» делает с сервером. */
export function useCloud(board: ReturnType<typeof useBoard>) {
  const user = useAuth();
  const [maps, setMaps] = useState<CloudMap[]>([]);
  const [space, setSpace] = useState<Space | null>(null);
  const [busy, setBusy] = useState<'loading.upload' | 'loading.copy' | null>(null);
  const [error, setError] = useState<CloudError | null>(null);
  // Загрузка долгая: после неё нужна доска, какой она стала, а не какой была при щелчке.
  const latest = useRef(board);
  useEffect(() => {
    latest.current = board;
  });

  const attempt = async (failure: CloudError, action: () => Promise<unknown>) => {
    setError(null);
    try {
      await action();
    } catch {
      setError(failure);
    }
  };

  const refresh = useCallback(async () => {
    setError(null);
    await refreshAuth();
    const id = currentUser()?.id;
    if (!id) return setMaps([]);
    try {
      const list = await listMaps();
      setMaps(list.maps);
      setSpace(list.space);
    } catch {
      setError('cloud.list_error');
    }
  }, []);

  /** Карта из списка: открытая — как на экране, прочие локальные из браузера, облачные с сервера. */
  const readContent = async (id: string): Promise<{ title: string; board: Board }> => {
    if (id === board.mapId) return { title: board.title, board };
    const local = board.maps.find((map) => map.id === id);
    if (local) return { title: local.title, board: local };
    if (!(await flushWriter(id))) throw new Error('unsaved changes');
    return readMap(id);
  };

  return {
    user,
    maps: user ? maps : [],
    space: user ? space : null,
    busy,
    error,
    refresh,
    clearError: () => setError(null),
    signIn: () => attempt('cloud.login_error', signIn),
    signOut: () =>
      attempt('cloud.error', async () => {
        // После выхода дописать будет нечем: с несохранёнными правками не выходим.
        if (!(await flushAll())) return setError('cloud.unsaved');
        // Свою облачную карту после выхода править нечем — уходим с неё.
        if (board.cloud && !board.readOnly) latest.current.closeCloud();
        await closeAll();
        await signOut();
        setMaps([]);
      }),
    open: (id: string) => {
      if (id !== board.mapId) void board.openCloud(id);
    },
    /** Переносит локальную карту в облако: в браузере она удаляется, только когда вся уже на сервере. */
    upload: async (localId: string) => {
      const map = board.maps.find((m) => m.id === localId);
      if (!user || !map) return;
      setBusy('loading.upload');
      setError(null);
      try {
        const id = await uploadMap(map.title, map);
        await refresh();
        const wasOpen = latest.current.mapId === localId;
        latest.current.deleteMap(localId);
        if (wasOpen) await latest.current.openCloud(id);
      } catch (e) {
        setError(reason(e, 'cloud.upload_error'));
      } finally {
        setBusy(null);
      }
    },
    read: readContent,
    /**
     * Копия карты там же, где оригинал: своей облачной — в облаке, локальной и чужой — в браузере. `rename` даёт
     * копии название. Открывается копия.
     */
    copy: async (id: string, rename: (title: string) => string) => {
      setBusy('loading.copy');
      setError(null);
      try {
        const source = await readContent(id);
        const title = rename(source.title);
        if (user && maps.some((map) => map.id === id)) {
          const copyId = await uploadMap(title, source.board);
          await refresh();
          await latest.current.openCloud(copyId);
        } else {
          // Картинки чужой карты сначала скачиваются; у своей локальной брать их больше неоткуда.
          const load = board.maps.some((map) => map.id === id) ? loadImage : requireImage;
          for (const image of source.board.markers.flatMap((marker) => marker.images ?? [])) await load(image);
          latest.current.createMap(title, mergeBoards(EMPTY_BOARD, source.board));
        }
      } catch (e) {
        setError(reason(e, 'cloud.copy_error'));
      } finally {
        setBusy(null);
      }
    },
    setVisibility: (visibility: Visibility) =>
      attempt('cloud.error', async () => {
        const id = board.mapId;
        if (!id) return;
        await flushWriter(id);
        await setVisibility(id, visibility);
        board.setVisibility(visibility);
      }),
    remove: (id: string) =>
      attempt('cloud.error', async () => {
        // Карта удаляется: несохранённое в неё уже не нужно.
        await closeWriter(id);
        await dropUnsent(id).catch(() => {});
        if (id === board.mapId) latest.current.closeCloud();
        await deleteMap(id);
        // Место освободилось: не влезшее в другие карты можно дописать.
        await flushAll();
        await refresh();
      }),
    link: mapLink,
  };
}
