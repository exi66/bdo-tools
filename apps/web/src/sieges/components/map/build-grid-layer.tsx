import { useEffect } from 'react';
import { useMap } from 'react-leaflet';
import L from 'leaflet';
import type { MapNode } from '@/sieges/types/map';
import { buildGridLines } from '@/sieges/map/build-grid';
import { BUILD_GRID_MIN_ZOOM, MAX_ZOOM, PROJECTION_ZOOM, TILE_BOUNDS } from '@/sieges/map/constants';
import { gameToPixel } from '@/sieges/map/coordinates';

function drawTile(canvas: HTMLCanvasElement, coords: L.Coords, size: number, rings?: [number, number][][]) {
  const ratio = window.devicePixelRatio || 1;
  canvas.width = canvas.height = size * ratio;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(ratio, ratio);

  // С контуром линии только внутри него.
  if (rings) {
    const scale = 2 ** (coords.z - PROJECTION_ZOOM);
    ctx.beginPath();
    for (const ring of rings) {
      ring.forEach(([x, y], i) =>
        ctx[i ? 'lineTo' : 'moveTo'](x * scale - coords.x * size, y * scale - coords.y * size),
      );
      ctx.closePath();
    }
    ctx.clip('evenodd');
  }

  const lines = buildGridLines(coords, size);
  ctx.beginPath();
  for (const x of lines.x) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, size);
  }
  for (const y of lines.y) {
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
  }
  ctx.strokeStyle = 'rgb(255 255 255 / 0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

/** Сетка клеток под постройки: внутри выделенной области, а без выделения — по всей карте. */
function BuildGridLayer({ area }: { area?: MapNode }) {
  const map = useMap();

  useEffect(() => {
    const rings = area && [area.polygon, ...(area.more ?? [])].map((ring) => ring.map(gameToPixel));

    const Grid = L.GridLayer.extend({
      createTile(this: L.GridLayer, coords: L.Coords) {
        const canvas = document.createElement('canvas');
        drawTile(canvas, coords, this.getTileSize().x, rings);
        return canvas;
      },
    }) as new (options: L.GridLayerOptions) => L.GridLayer;

    const layer = new Grid({
      bounds: rings ? L.latLngBounds(rings.flat().map((point) => map.unproject(point, PROJECTION_ZOOM))) : TILE_BOUNDS,
      minZoom: BUILD_GRID_MIN_ZOOM,
      maxZoom: MAX_ZOOM,
      noWrap: true,
      zIndex: 2,
    });
    layer.addTo(map);

    return () => {
      layer.remove();
    };
  }, [map, area]);

  return null;
}

export { BuildGridLayer };
