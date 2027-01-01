import { z } from 'zod';
import { withMapId } from '@/lib/map-path';
import type { Board } from '@/sieges/types/map';
import { json, request } from '@/sieges/app/cloud/client';
import { createObject, readObjects, stampOf } from '@/sieges/app/cloud/objects';
import { inParallel } from '@/sieges/app/cloud/parallel';
import { createId } from '@/sieges/map/id';
import { boardItems, type Item } from '@/sieges/map/sync';

export const mapSchema = z.object({
  id: z.string(),
  owner: z.string(),
  title: z.string(),
  visibility: z.enum(['private', 'link']),
});

export type CloudMap = z.infer<typeof mapSchema>;
export type Visibility = CloudMap['visibility'];

const listSchema = z.object({ maps: z.array(z.unknown()), used: z.number(), limit: z.number() });

/** Bytes taken by the user's maps and how many they may take. */
export interface Space {
  used: number;
  limit: number;
}

/** The maps of the signed-in user. */
export async function listMaps(): Promise<{ maps: CloudMap[]; space: Space }> {
  const { maps, ...space } = listSchema.parse(await request('/api/maps'));
  return { maps: maps.flatMap((map) => mapSchema.safeParse(map).data ?? []), space };
}

export async function readMap(id: string): Promise<CloudMap & { board: Board; stamps: Map<string, string> }> {
  const { map, board, stamps } = await readObjects(id);
  // The empty key is the map itself.
  stamps.set('', stampOf(map));
  return { ...mapSchema.parse(map), board, stamps };
}

/** Copies a map to the server and returns the id of the copy; one that failed halfway is removed. */
export async function uploadMap(title: string, board: Board): Promise<string> {
  const { id } = z.object({ id: z.string() }).parse(await request('/api/maps', json('POST', { title })));
  try {
    // Ids of their own: one file may be uploaded twice.
    const create = (item: Item) => createObject(id, createId(), item, true);
    const items = boardItems(board);
    await inParallel(
      items.filter((item) => item.kind === 'marker'),
      create,
    );
    // Drawings one by one: the order of creation is the order they lie on each other.
    for (const item of items.filter((item) => item.kind === 'drawing')) await create(item);
  } catch (error) {
    await deleteMap(id).catch(() => {});
    throw error;
  }
  return id;
}

/** Returns the stamp of the change. */
export async function setTitle(id: string, title: string): Promise<string> {
  return stampOf(await request(`/api/maps/${id}`, json('PUT', { title })));
}

export async function setVisibility(id: string, visibility: Visibility) {
  await request(`/api/maps/${id}`, json('PUT', { visibility }));
}

export async function deleteMap(id: string) {
  await request(`/api/maps/${id}`, { method: 'DELETE' });
}

export const mapLink = (id: string) => {
  const url = new URL(location.href);
  url.pathname = withMapId(url.pathname, id);
  url.search = '';
  url.hash = '';
  return url.href;
};
