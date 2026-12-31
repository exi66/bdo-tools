import { z } from 'zod';
import { listen, send } from '@/sieges/app/cloud/live';

const point = { x: z.number(), y: z.number() };

const presenceSchema = z.object({
  user: z.object({ id: z.string(), name: z.string() }),
  x: z.number().optional(),
  y: z.number().optional(),
  tool: z.string().optional(),
  object: z.string().optional(),
  /** Выбранный нод или замок. */
  node: z.number().optional(),
  /** Включённые слои карты. */
  layers: z.record(z.string(), z.boolean()).optional(),
  /** Скриншот, открытый во весь экран. */
  image: z.string().optional(),
  /** Что у автора на экране: середина и приближение. */
  view: z.object({ ...point, zoom: z.number() }).optional(),
  text: z.object({ ...point, value: z.string() }).optional(),
});

export type Presence = z.infer<typeof presenceSchema>;
/** Что отправляет автор; координаты игровые, без них курсора на карте нет. */
export type Cursor = Omit<Presence, 'user'>;

export const sendCursor = (mapId: string, cursor: Cursor) => send(mapId, cursor);

/** How many others have the map open, on every change of it: with none there is nobody to send to. */
export function watchViewers(mapId: string, onCount: (count: number) => void) {
  return listen(mapId, (event, data) => {
    if (event === 'watchers') onCount(Number(data));
  });
}

export function watchCursors(mapId: string, onCursor: (presence: Presence) => void) {
  return listen(mapId, (event, data) => {
    const presence = event === 'presence' && presenceSchema.safeParse(data).data;
    if (presence) onCursor(presence);
  });
}
