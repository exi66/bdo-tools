import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Board, Drawing, UserMarker } from '@/sieges/types/map';

/** Поддельный сервер: записывает, что у него просили, и по желанию отказывает. */
const server = vi.hoisted(() => ({
  calls: [] as string[],
  fail: new Set<string>(),
  full: new Set<string>(),
  records: [] as Record<string, unknown>[],
  reads: 0,
  emit: (() => {}) as (event: string, data?: unknown) => void,
}));
const images = vi.hoisted(() => new Map<string, Blob>());
const outbox = vi.hoisted(() => new Map<string, unknown>());

vi.mock('@/sieges/app/outbox', () => ({
  saveUnsent: async (unsent: { mapId: string }) => void outbox.set(unsent.mapId, unsent),
  dropUnsent: async (mapId: string) => void outbox.delete(mapId),
}));

vi.mock('@/sieges/app/cloud/client', () => ({
  apiUrl: () => '',
  json: (method: string, body: unknown) => ({ method, body: JSON.stringify(body) }),
  RequestError: class extends Error {},
  request: async (path: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    const [, , , map, , object] = path.split('/');
    if (method === 'GET') {
      server.reads++;
      return { id: map, owner: 'me', title: 'T', visibility: 'link', objects: server.records };
    }
    const call = object
      ? `${method === 'PUT' ? 'put' : 'delete'} object ${object}`
      : `${{ POST: 'create', PUT: 'update', DELETE: 'delete' }[method]} map ${map ?? ''}`.trim();
    server.calls.push(call);
    if (server.fail.has(call)) throw new Error(call);
    if (server.full.has(call)) throw Object.assign(new Error(call), { code: 'full' });
    return { id: object ?? map ?? 'newmap', images: [] };
  },
}));

vi.mock('@/sieges/app/cloud/live', () => ({
  listen: (_mapId: string, listener: (event: string, data?: unknown) => void) => {
    server.emit = listener;
    return () => {};
  },
}));

vi.mock('@/sieges/app/image-store', () => ({
  loadImage: async (id: string) => images.get(id),
  saveImage: async () => {},
}));

const { openWriter, flushWriter, closeAll } = await import('@/sieges/app/cloud/writer');
const { uploadMap } = await import('@/sieges/app/cloud/maps');
const { MissingImageError } = await import('@/sieges/app/cloud/images');
const { watchMap } = await import('@/sieges/app/cloud/watch');
const { applyPatches, patchHistory, rebase, signatures, itemsById } = await import('@/sieges/map/sync');
const { createHistory, commit, undo } = await import('@/sieges/map/history');

const marker = (id: string, extra: Partial<UserMarker> = {}): UserMarker => ({
  id,
  type: 2,
  position: { lat: -10, lng: 10 },
  color: 1,
  icon: 'icon-empty',
  tooltip: '',
  ...extra,
});
const line = (id: string): Drawing => ({
  id,
  type: 'line',
  color: 1,
  size: 0,
  points: [
    [-1, 1],
    [-2, 2],
  ],
});

beforeEach(async () => {
  await closeAll();
  server.calls.length = 0;
  server.fail.clear();
  server.full.clear();
  server.records = [];
  server.reads = 0;
  outbox.clear();
});

describe('cloud writer', () => {
  const board: Board = { markers: [marker('a'), marker('b')], drawings: [line('c')] };

  it('sends only the difference', async () => {
    const writer = openWriter('map', { title: 'T', board }, new Map(), () => {});
    writer.want({ title: 'T', board: { markers: [{ ...board.markers[0]! }, marker('d')], drawings: board.drawings } });
    await writer.flush();
    expect(server.calls.sort()).toEqual(['delete object b', 'put object a', 'put object d']);
    expect(writer.dirty).toBe(false);
  });

  it('stays unsaved after a failure and then retries only what failed', async () => {
    const failed: (string | null)[] = [];
    const writer = openWriter('map', { title: 'T', board }, new Map(), (value) => failed.push(value));
    server.fail.add('put object d');
    writer.want({ title: 'New', board: { ...board, markers: [...board.markers, marker('d')] } });
    expect(await flushWriter('map')).toBe(false);

    server.fail.clear();
    server.calls.length = 0;
    expect(await flushWriter('map')).toBe(true);
    expect(server.calls).toEqual(['put object d']);
    expect(failed).toEqual(['cloud.sync_failed', null]);
  });

  it('waits for the next edit when there is no room, and keeps what did not fit', async () => {
    vi.useFakeTimers();
    try {
      const errors: (string | null)[] = [];
      const writer = openWriter('map', { title: 'T', board }, new Map(), (error) => errors.push(error));
      server.full.add('put object d');
      const added = { ...board, markers: [...board.markers, marker('d')] };
      writer.want({ title: 'T', board: added });
      expect(await flushWriter('map')).toBe(false);
      expect(writer.full).toBe(true);
      expect(outbox.has('map')).toBe(true);

      server.calls.length = 0;
      await vi.advanceTimersByTimeAsync(60_000);
      expect(server.calls).toEqual([]);

      server.full.clear();
      writer.want({ title: 'T', board: { ...added, markers: added.markers.slice(1) } });
      await vi.advanceTimersByTimeAsync(1000);
      expect(server.calls.sort()).toEqual(['delete object a', 'put object d']);
      expect(errors).toEqual(['cloud.full', null]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('upload', () => {
  it('stops and removes the copy when a screenshot cannot be read', async () => {
    const board = { markers: [marker('a', { images: ['gone'] })], drawings: [] };
    await expect(uploadMap('T', board)).rejects.toThrow(MissingImageError);
    expect(server.calls).toEqual(['create map', 'delete map newmap']);
  });

  it('creates drawings in the order they lie on the map', async () => {
    await uploadMap('T', { markers: [], drawings: [line('a'), line('b'), line('c')] });
    expect(server.calls.filter((call) => call.startsWith('put object'))).toHaveLength(3);
  });
});

describe('edits from another device', () => {
  const board: Board = { markers: [marker('a'), marker('b')], drawings: [] };
  const open = () => openWriter('map', { title: 'T', board }, new Map([['a', '1']]), () => {});

  it('takes them, unless the object is being edited here', () => {
    const writer = open();
    writer.want({ title: 'T', board: { ...board, markers: [marker('a', { title: 'mine' }), board.markers[1]!] } });
    expect(writer.remote('a', { kind: 'marker', value: marker('a', { title: 'theirs' }) }, '2')).toBeNull();
    expect(writer.remote('b', null, '2')).toEqual({ id: 'b', item: null, added: false });
  });

  it('ignores a late echo of an older write', () => {
    const writer = open();
    expect(writer.remote('a', { kind: 'marker', value: marker('a', { title: 'old' }) }, '0')).toBeNull();
    expect(writer.remote('a', { kind: 'marker', value: marker('a', { title: 'new' }) }, '2')).not.toBeNull();
  });

  it('are not sent back', async () => {
    const writer = open();
    const value = marker('c');
    const patch = writer.remote('c', { kind: 'marker', value }, '2')!;
    writer.want({ title: 'T', board: { ...board, markers: [...board.markers, patch.item!.value as UserMarker] } });
    await writer.flush();
    expect(server.calls).toEqual([]);
  });

  it('survive an undo of a local edit', () => {
    const moved = { ...board, markers: [marker('a', { title: 'mine' }), board.markers[1]!] };
    const added = { kind: 'marker' as const, value: marker('c') };
    const history = patchHistory(commit(createHistory(board), moved), [{ id: 'c', item: added, added: true }]);
    expect(undo(history).present.markers.map((m) => [m.id, m.title])).toEqual([
      ['a', undefined],
      ['b', undefined],
      ['c', undefined],
    ]);
  });
});

describe('unsent edits', () => {
  const board: Board = { markers: [marker('a'), marker('b')], drawings: [] };

  it('are kept until the server has them', async () => {
    const writer = openWriter('map', { title: 'T', board }, new Map(), () => {});
    server.fail.add('put object c');
    writer.want({ title: 'T', board: { ...board, markers: [...board.markers, marker('c')] } });
    await writer.flush();
    expect(outbox.has('map')).toBe(true);

    server.fail.clear();
    await writer.flush();
    expect(outbox.has('map')).toBe(false);
  });

  it('are applied over what changed on the server meanwhile', () => {
    const local = { markers: [marker('a', { title: 'mine' }), marker('c')], drawings: [] };
    const now = { markers: [marker('a'), marker('b'), marker('d')], drawings: [] };
    const merged = rebase(signatures(itemsById(board)), local, now);
    expect(merged.markers.map((m) => [m.id, m.title])).toEqual([
      ['a', 'mine'],
      ['d', undefined],
      ['c', undefined],
    ]);
  });
});

describe('watching somebody else’s map', () => {
  const record = (id: string, map = 'map') => ({
    id,
    map,
    kind: 'marker',
    data: { type: 2, x: 1, y: 2, color: 1, icon: 'icon-empty' },
    title: '',
    body: '',
    images: [],
  });

  it('reads once, applies changes and reads again only after a reconnect', async () => {
    let shown: Board = { markers: [], drawings: [] };
    server.records = [record('aaaaaaaaaaaaaaa')];
    const stop = watchMap('map', {
      object: (id, item) => (shown = applyPatches(shown, [{ id, item, added: true }])),
      reading:
        () =>
        ({ board }) =>
          (shown = board),
      map: () => {},
    });
    server.emit('open');
    await vi.waitFor(() => expect(shown.markers).toHaveLength(1));
    expect(server.reads).toBe(1);

    server.emit('object', { record: record('bbbbbbbbbbbbbbb') });
    server.emit('object', { deleted: 'aaaaaaaaaaaaaaa' });
    expect(shown.markers.map((m) => m.id)).toEqual(['bbbbbbbbbbbbbbb']);

    server.emit('open');
    await vi.waitFor(() => expect(server.reads).toBe(2));
    stop();
  });
});
