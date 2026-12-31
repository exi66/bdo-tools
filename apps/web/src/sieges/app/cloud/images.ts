import { apiUrl } from '@/sieges/app/cloud/client';
import { loadImage as loadStored, saveImage } from '@/sieges/app/image-store';

/** Which images are on the server: image id → the address of the object it can be downloaded from. */
const sources = new Map<string, string>();

export function rememberImages(mapId: string, objectId: string, imageIds: string[]) {
  for (const id of imageIds) sources.set(id, `/api/maps/${mapId}/objects/${objectId}`);
}

async function download(id: string): Promise<Blob | undefined> {
  const source = sources.get(id);
  if (!source) return;
  const response = await fetch(`${apiUrl()}${source}/images/${id}`, { credentials: 'include' });
  return response.ok ? response.blob() : undefined;
}

/** The image can be read neither from the browser nor from the server. */
export class MissingImageError extends Error {}

/** As `loadImage`, for when one cannot go on without the image. */
export async function requireImage(id: string): Promise<Blob> {
  const blob = await loadImage(id);
  if (!blob) throw new MissingImageError(id);
  return blob;
}

/** For a card: somebody else's image is shown from the server and not kept. */
export async function loadThumbnail(id: string): Promise<Blob | undefined> {
  const stored = await loadStored(id).catch(() => undefined);
  return stored ?? download(id).catch(() => undefined);
}

/** The image from the browser, or else from the server; a downloaded one stays in the browser. */
export async function loadImage(id: string): Promise<Blob | undefined> {
  const stored = await loadStored(id).catch(() => undefined);
  if (stored) return stored;
  const blob = await download(id).catch(() => undefined);
  if (blob) await saveImage(id, blob).catch(() => {});
  return blob;
}
