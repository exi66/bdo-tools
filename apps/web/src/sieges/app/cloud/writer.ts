import type { Board } from '@/sieges/types/map';
import { setTitle } from '@/sieges/app/cloud/maps';
import { createObject, deleteObject, updateObject } from '@/sieges/app/cloud/objects';
import { inParallel } from '@/sieges/app/cloud/parallel';
import { dropUnsent, saveUnsent } from '@/sieges/app/outbox';
import { applyPatches, itemsById, signature, signatures, type Item, type Patch } from '@/sieges/map/sync';

export interface MapState {
  title: string;
  board: Board;
}

const DELAY = 500;
const RETRY = 5000;

const isGone = (error: unknown) => (error as { status?: number }).status === 404;
/** Не хватает места: повторять бесполезно, пока что-нибудь не удалят. */
const isFull = (error: unknown) => (error as { code?: string }).code === 'full';

/** Почему изменения не дошли; значение — ключ сообщения. */
export type SyncError = 'cloud.sync_failed' | 'cloud.full';

/**
 * Дописывает на сервер изменения своей карты: сравнивает то, что там лежит, с тем, что на экране, и шлёт только
 * разницу. Правки подряд копятся, записи идут по одной. Недошедшее лежит ещё и в браузере (`outbox`).
 *
 * Та же карта может меняться с другого своего устройства: такие изменения принимаются (`remote`), если этот объект
 * здесь не правят.
 */
class CloudWriter {
  private title: string;
  private items: Map<string, Item>;
  private wanted: MapState;
  private pending = false;
  private running: Promise<void> | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private stopped = false;
  /** Последняя запись не прошла только из-за места. */
  full = false;
  /** Когда объект в последний раз менялся на сервере, насколько мы знаем; пустой ключ — сама карта. */
  private readonly seen: Map<string, string>;
  private readonly sending = new Set<string>();
  /** Счётчик своих записей и на каком по счёту объект записан: чтение, начатое раньше, о нём не знает. */
  private writes = 0;
  private readonly written = new Map<string, number>();
  private readonly mapId: string;
  private readonly onStatus: (error: SyncError | null) => void;

  constructor(
    mapId: string,
    initial: MapState,
    stamps: Map<string, string>,
    onStatus: (error: SyncError | null) => void,
  ) {
    this.seen = new Map(stamps);
    this.mapId = mapId;
    this.onStatus = onStatus;
    this.title = initial.title;
    this.items = itemsById(initial.board);
    this.wanted = initial;
  }

  get dirty() {
    return this.pending || !!this.running;
  }

  want(state: MapState) {
    if (state.board === this.wanted.board && state.title === this.wanted.title) return;
    this.wanted = state;
    this.pending = true;
    this.keep();
    // Таймер не переносим: иначе при наборе без пауз зрители не увидели бы ничего.
    this.timer ??= setTimeout(() => void this.flush(), DELAY);
  }

  flush(): Promise<void> {
    this.clearTimer();
    this.running ??= this.write().finally(() => (this.running = null));
    return this.running;
  }

  stop() {
    this.stopped = true;
    this.pending = false;
    this.clearTimer();
    void dropUnsent(this.mapId).catch(() => {});
    return this.running ?? Promise.resolve();
  }

  /** Отметка перед чтением карты с сервера, для `reconcile`. */
  mark() {
    return this.writes;
  }

  /** Объект изменили не здесь. Возвращает, что поменять на экране; `null` — ничего. */
  remote(id: string, item: Item | null, stamp: string): Patch | null {
    const before = this.items.get(id);
    const wanted = itemsById(this.wanted.board).get(id);
    // Своя правка ещё не дошла — она и победит.
    if (this.stopped || this.sending.has(id) || wanted?.value !== before?.value) return null;
    // Запоздавшее эхо: этот объект с тех пор записан новее.
    const known = this.seen.get(id);
    if (item && known && stamp <= known) return null;
    if (item) this.seen.set(id, stamp);
    if (item ? before && signature(before) === signature(item) : !before) return null;

    const patch = { id, item, added: !before };
    if (item) this.items.set(id, item);
    else this.items.delete(id);
    this.wanted = { ...this.wanted, board: applyPatches(this.wanted.board, [patch]) };
    return patch;
  }

  /** То же для карты, прочитанной целиком: после обрыва связи события потеряны. */
  reconcile(server: Board, stamps: Map<string, string>, since: number): Patch[] {
    const theirs = itemsById(server);
    const ids = new Set([...this.items.keys(), ...theirs.keys()]);
    return [...ids].flatMap((id) => {
      if ((this.written.get(id) ?? 0) > since) return [];
      return this.remote(id, theirs.get(id) ?? null, stamps.get(id) ?? '') ?? [];
    });
  }

  /** Название поменяли не здесь. `true` — его надо показать. */
  remoteTitle(title: string, stamp: string) {
    const known = this.seen.get('');
    if (this.wanted.title !== this.title || (known && stamp <= known) || title === this.title) return false;
    this.seen.set('', stamp);
    this.title = title;
    this.wanted = { ...this.wanted, title };
    return true;
  }

  /** Запоминает недошедшее в браузере, а когда всё дошло — забывает. */
  private keep() {
    const { title, board } = this.wanted;
    const items = itemsById(board);
    const same =
      title === this.title &&
      items.size === this.items.size &&
      [...items].every(([id, item]) => this.items.get(id)?.value === item.value);
    const done = same
      ? dropUnsent(this.mapId)
      : saveUnsent({ mapId: this.mapId, title, board, baseTitle: this.title, base: signatures(this.items) });
    // Хранилище недоступно: останется только в памяти.
    void done.catch(() => {});
  }

  private clearTimer() {
    clearTimeout(this.timer);
    this.timer = undefined;
  }

  private async write() {
    while (this.pending && !this.stopped) {
      this.pending = false;
      const error = await this.apply(this.wanted);
      this.full = error === 'cloud.full';
      if (!this.stopped) this.keep();
      this.onStatus(error);
      if (error) {
        this.pending = true;
        // Без места ждём следующей правки: она может как раз что-то удалить.
        if (!this.stopped && !this.full) {
          this.clearTimer();
          this.timer = setTimeout(() => void this.flush(), RETRY);
        }
        return;
      }
    }
  }

  /** Почему что-то не записалось. Записанное запоминается по одному, повтор шлёт только остальное. */
  private async apply({ title, board }: MapState) {
    let failure: SyncError | null = null;
    const attempt = async (write: () => Promise<unknown>, done: () => void) => {
      if (this.stopped) return;
      try {
        await write();
        done();
      } catch (error) {
        // Прочие сбои важнее: после них запись повторяется.
        if (!isFull(error)) failure = 'cloud.sync_failed';
        else failure ??= 'cloud.full';
      }
    };

    if (title !== this.title) {
      await attempt(
        async () => this.seen.set('', await setTitle(this.mapId, title)),
        () => (this.title = title),
      );
    }

    const wanted = itemsById(board);
    const send = async (id: string, write: () => Promise<unknown>, done: () => void) => {
      this.sending.add(id);
      await attempt(write, done);
      this.sending.delete(id);
      this.written.set(id, ++this.writes);
    };
    const remove = ([id, item]: [string, Item]) =>
      send(
        id,
        () =>
          deleteObject(this.mapId, id, item).catch((error) => {
            if (!isGone(error)) throw error;
          }),
        () => this.items.delete(id),
      );
    const save = ([id, item]: [string, Item]) => {
      const before = this.items.get(id);
      return send(
        id,
        async () => {
          const stamp = before
            ? await updateObject(this.mapId, id, before, item)
            : await createObject(this.mapId, id, item);
          this.seen.set(id, stamp);
        },
        () => this.items.set(id, item),
      );
    };

    await inParallel(
      [...this.items].filter(([id]) => !wanted.has(id)),
      remove,
    );
    const changed = [...wanted].filter(([id, item]) => this.items.get(id)?.value !== item.value);
    await inParallel(
      changed.filter(([, item]) => item.kind === 'marker'),
      save,
    );
    // Фигуры по одной: порядок создания — это порядок наложения.
    for (const entry of changed.filter(([, item]) => item.kind === 'drawing')) await save(entry);
    return failure as SyncError | null;
  }
}

const writers = new Map<string, CloudWriter>();

/** `initial` — то, что сейчас на сервере. */
export function openWriter(
  mapId: string,
  initial: MapState,
  stamps: Map<string, string>,
  onStatus: (error: SyncError | null) => void,
) {
  const writer = new CloudWriter(mapId, initial, stamps, onStatus);
  writers.set(mapId, writer);
  return writer;
}

export const getWriter = (mapId: string) => writers.get(mapId);

/** Дописывает всё, что не записано. `false`, если не вышло. */
export async function flushWriter(mapId: string) {
  const writer = writers.get(mapId);
  if (!writer) return true;
  await writer.flush();
  return !writer.dirty;
}

/** Забывает карту: перед её удалением и после выхода. */
export async function closeWriter(mapId: string) {
  await writers.get(mapId)?.stop();
  writers.delete(mapId);
}

/** Дописывает все карты. `false`, если где-то не вышло. */
export async function flushAll() {
  const results = await Promise.all([...writers.keys()].map(flushWriter));
  return results.every(Boolean);
}

export const closeAll = () => Promise.all([...writers.keys()].map(closeWriter));

export const hasUnsaved = () => [...writers.values()].some((writer) => writer.dirty);
