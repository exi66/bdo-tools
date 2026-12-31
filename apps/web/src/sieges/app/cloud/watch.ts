import { z } from 'zod';
import { listen } from '@/sieges/app/cloud/live';
import { mapSchema, type CloudMap } from '@/sieges/app/cloud/maps';
import { boardFromRecords, readObjects, stampOf, type ServerBoard } from '@/sieges/app/cloud/objects';
import { boardItems, type Item } from '@/sieges/map/sync';

interface Handlers {
  /** One object was changed; `item: null` means deleted. */
  object: (id: string, item: Item | null, stamp: string) => void;
  /** The whole map is about to be read; the returned function gets what was read. */
  reading: () => (server: ServerBoard) => void;
  map: (map: CloudMap, stamp: string) => void;
}

const changeSchema = z.union([
  z.object({ deleted: z.string() }),
  z.object({ record: z.object({ id: z.string() }).loose() }),
]);

/** Follows a cloud map: changes come at once. Returns how to stop. */
export function watchMap(mapId: string, handlers: Handlers) {
  let stopped = false;

  // While there was no connection events were lost: read the whole map again.
  const reload = async () => {
    const apply = handlers.reading();
    const server = await readObjects(mapId).catch(() => null);
    if (server && !stopped) apply(server);
  };

  const stop = listen(mapId, (event, data) => {
    if (stopped) return;
    if (event === 'open') return void reload();
    if (event === 'map') {
      const map = mapSchema.safeParse(data).data;
      if (map) handlers.map(map, stampOf(data));
      return;
    }
    const change = event === 'object' && changeSchema.safeParse(data).data;
    if (!change) return;
    if ('deleted' in change) return handlers.object(change.deleted, null, '');
    const [item] = boardItems(boardFromRecords([change.record]));
    if (item) handlers.object(change.record.id, item, stampOf(change.record));
  });

  return () => {
    stopped = true;
    stop();
  };
}
