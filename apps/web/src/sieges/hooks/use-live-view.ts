import { useState } from 'react';
import type L from 'leaflet';
import type { useBoard } from '@/sieges/hooks/use-board';
import { useAuthorCursor } from '@/sieges/hooks/use-author-cursor';
import { useFollowAuthor } from '@/sieges/hooks/use-follow-author';
import type { LayerVisibility } from '@/sieges/hooks/use-layer-visibility';
import type { useMarkerPopup } from '@/sieges/hooks/use-marker-popup';
import { useShareCursor } from '@/sieges/hooks/use-share-cursor';
import type { DrawTool } from '@/sieges/types/tools';
import type { MapPoint } from '@/sieges/types/map';

interface Own {
  tool: DrawTool;
  markerPopup: ReturnType<typeof useMarkerPopup>;
  node: number | null;
  layers: LayerVisibility;
  /** Подпись, которую сейчас набирают. */
  text: { at: MapPoint } | null;
}

/**
 * Живая сторона карты, доступной по ссылке: автор показывает зрителям, чем занят, зритель видит его и может
 * следить. Отдаёт то, что сейчас должно быть на экране: своё или, во время слежки, авторское.
 */
export function useLiveView(
  map: L.Map | null,
  board: ReturnType<typeof useBoard>,
  { tool, markerPopup, node, layers, text }: Own,
) {
  const { readOnly } = board;
  // Курсоры есть у карт, доступных по ссылке: автор свой отправляет, остальные смотрят.
  const sharedId = board.cloud && board.cloud.visibility !== 'private' ? (board.mapId ?? undefined) : undefined;
  /** Скриншот, открытый во весь экран. */
  const [zoomed, setZoomed] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  useShareCursor(map, readOnly ? undefined : sharedId, {
    tool,
    object: markerPopup.marker?.id,
    node: node ?? undefined,
    layers,
    image: zoomed ?? undefined,
    text: text && !readOnly ? { at: text.at, value: typed } : undefined,
  });
  const author = useAuthorCursor(readOnly ? sharedId : undefined, board.cloud?.owner);
  const follow = useFollowAuthor(map, author);
  // Пока смотрим за автором, на экране его выбор, а свой ждёт: после слежки всё остаётся как было.
  const { stream } = follow;
  const shownLayers: LayerVisibility = stream?.layers ? { ...layers, ...stream.layers } : layers;
  const shownNodeId = stream ? (stream.node ?? null) : node;
  const shownPopup = stream ? (stream.object ? { id: stream.object, kind: 'card' as const } : null) : markerPopup.popup;

  return {
    sharedId,
    author,
    follow,
    stream,
    layers: shownLayers,
    node: shownNodeId,
    popup: shownPopup,
    setZoomed,
    setTyped,
  };
}
