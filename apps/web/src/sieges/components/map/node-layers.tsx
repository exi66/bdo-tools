import { useMemo } from 'react';
import { Marker, Polygon, useMap } from 'react-leaflet';
import type { DivIcon, LatLng, LatLngExpression } from 'leaflet';
import type { GamePoint, MapNode } from '@/sieges/types/map';
import { gameToPixel } from '@/sieges/map/coordinates';
import { PROJECTION_ZOOM, WORLD_RING } from '@/sieges/map/constants';

/** Перевод игровых координат в LatLng карты. */
export function useGameToLatLng() {
  const map = useMap();
  return useMemo(() => (point: GamePoint) => map.unproject(gameToPixel(point), PROJECTION_ZOOM), [map]);
}

interface NodeLike {
  id: number;
  location: GamePoint;
}

interface NodeMarkersLayerProps<T extends NodeLike> {
  nodes: T[];
  createIcon: (node: T) => DivIcon;
  onNodeClick: (nodeId: number) => void;
}

/** Слой кликабельных маркеров для узлов, территорий и панорам. */
function NodeMarkersLayer<T extends NodeLike>({ nodes, createIcon, onNodeClick }: NodeMarkersLayerProps<T>) {
  const toLatLng = useGameToLatLng();

  const items = useMemo(
    () =>
      nodes.map((node) => ({
        id: node.id,
        position: toLatLng(node.location),
        icon: createIcon(node),
      })),
    [nodes, createIcon, toLatLng],
  );

  return items.map((item) => (
    <Marker
      key={item.id}
      position={item.position}
      icon={item.icon}
      eventHandlers={{ click: () => onNodeClick(item.id) }}
    />
  ));
}

interface RegionHighlightLayerProps {
  nodes: MapNode[];
  selectedNodeId: number | null;
  dashed?: boolean;
}

/** Затемняет всё, кроме выбранного региона, и обводит его контур. */
function RegionHighlightLayer({ nodes, selectedNodeId, dashed = false }: RegionHighlightLayerProps) {
  const toLatLng = useGameToLatLng();

  const region = useMemo(() => {
    const node = nodes.find((n) => n.id === selectedNodeId);
    if (!node?.polygon?.length) return null;

    const rings: LatLng[][] = [node.polygon, ...(node.more ?? [])].map((ring) => ring.map((pt) => toLatLng(pt)));
    return {
      id: node.id,
      outline: rings,
      // Filled by the even-odd rule: every ring is cut out of the shade, a ring inside a ring is shaded again.
      mask: [WORLD_RING, ...rings] as LatLngExpression[][],
    };
  }, [nodes, selectedNodeId, toLatLng]);

  if (!region) return null;

  // Цвета задаются CSS-классами, чтобы следовать за сменой темы.
  // className и читаются только при создании слоя, поэтому
  // передаются отдельными props, а не через pathOptions (там — setStyle).
  return (
    <>
      <Polygon
        key={`${region.id}-mask`}
        positions={region.mask}
        interactive={false}
        className="map-region-mask"
        pathOptions={{
          stroke: false,
          fillOpacity: 0.5,
        }}
      />
      <Polygon
        key={`${region.id}-outline`}
        positions={region.outline}
        interactive={false}
        className="map-region-outline"
        pathOptions={{
          weight: 2,
          fill: false,
          dashArray: dashed ? [10, 10] : undefined,
        }}
      />
    </>
  );
}

export { NodeMarkersLayer, RegionHighlightLayer };
