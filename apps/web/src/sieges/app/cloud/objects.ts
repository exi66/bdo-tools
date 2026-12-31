import { z } from 'zod';
import type { Board } from '@/sieges/types/map';
import { request } from '@/sieges/app/cloud/client';
import { loadImage, rememberImages, requireImage } from '@/sieges/app/cloud/images';
import { storedDrawingsSchema } from '@/sieges/map/drawings';
import { IMAGE_TYPES } from '@/sieges/map/images';
import { storedMarkersSchema } from '@/sieges/map/markers';
import {
  drawingFromObject,
  drawingObjectSchema,
  drawingToObject,
  markerFromObject,
  markerObjectSchema,
  markerToObject,
} from '@/sieges/map/objects';
import type { Item } from '@/sieges/map/sync';

const placed = { id: z.string(), map: z.string() };
const recordSchema = z.discriminatedUnion('kind', [
  markerObjectSchema.extend({ ...placed, images: z.array(z.string()).catch([]) }),
  drawingObjectSchema.extend(placed),
]);

/** Записи чужой или своей карты; испорченные пропускаются по одной. */
export function boardFromRecords(records: unknown[]): Board {
  const markers: unknown[] = [];
  const drawings: unknown[] = [];
  for (const record of records) {
    const object = recordSchema.safeParse(record).data;
    if (!object) continue;
    if (object.kind === 'marker') {
      rememberImages(object.map, object.id, object.images);
      markers.push(markerFromObject(object, object.id, object.images));
    } else {
      drawings.push(drawingFromObject(object, object.id));
    }
  }
  return { markers: storedMarkersSchema.parse(markers), drawings: storedDrawingsSchema.parse(drawings) };
}

/** Время последней правки записи: по нему отличают запоздавшее событие от нового. */
export const stampOf = (record: unknown) => (record as { updated?: string }).updated ?? '';

export interface ServerBoard {
  board: Board;
  stamps: Map<string, string>;
}

const mapResponse = z.object({ objects: z.array(z.unknown()) }).loose();

export async function readObjects(mapId: string): Promise<ServerBoard & { map: unknown }> {
  const { objects, ...map } = mapResponse.parse(await request(`/api/maps/${mapId}`));
  const stamps = new Map(objects.map((record) => [(record as { id: string }).id, stampOf(record)]));
  return { board: boardFromRecords(objects), stamps, map };
}

const fields = (item: Item) => {
  if (item.kind === 'drawing') return drawingToObject(item.value);
  const object = markerToObject(item.value);
  // Пустая строка, а не пропуск: иначе стёртый текст остался бы на сервере.
  return { ...object, title: object.title ?? '', body: object.body ?? '' };
};

const imagesOf = (item: Item) => (item.kind === 'marker' ? (item.value.images ?? []) : []);

/** С `strict` непрочитанная картинка — ошибка, без него она пропускается. */
async function imageFiles(ids: string[], strict = false) {
  const files: File[] = [];
  for (const id of ids) {
    const blob = strict ? await requireImage(id) : await loadImage(id);
    const extension = blob && IMAGE_TYPES[blob.type];
    if (blob && extension) files.push(new File([blob], `${id}.${extension}`, { type: blob.type }));
  }
  return files;
}

async function put(mapId: string, id: string, item: Item, images: File[], remove: string[]) {
  const form = new FormData();
  form.set('object', JSON.stringify(fields(item)));
  form.set('remove', JSON.stringify(remove));
  for (const image of images) form.append('images', image);
  const record = await request(`/api/maps/${mapId}/objects/${id}`, { method: 'PUT', body: form });
  rememberImages(mapId, id, z.object({ images: z.array(z.string()) }).parse(record).images);
  return stampOf(record);
}

export async function createObject(mapId: string, id: string, item: Item, strict = false) {
  return put(mapId, id, item, await imageFiles(imagesOf(item), strict), []);
}

export async function updateObject(mapId: string, id: string, before: Item, after: Item) {
  const added = imagesOf(after).filter((image) => !imagesOf(before).includes(image));
  const removed = imagesOf(before).filter((image) => !imagesOf(after).includes(image));
  // Отмена может вернуть картинку: пока она на сервере, берём копию себе.
  for (const image of removed) await loadImage(image);
  return put(mapId, id, after, await imageFiles(added), removed);
}

export async function deleteObject(mapId: string, id: string, item: Item) {
  for (const image of imagesOf(item)) await loadImage(image);
  await request(`/api/maps/${mapId}/objects/${id}`, { method: 'DELETE' });
}
