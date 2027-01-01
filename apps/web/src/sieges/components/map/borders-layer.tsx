import { Fragment, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Marker, Polygon } from 'react-leaflet';
import L from 'leaflet';
import type { ParseKeys } from 'i18next';
import { useErrorToast } from '@/sieges/hooks/use-error-toast';
import { useGameToLatLng } from '@/sieges/components/map/node-layers';
import type { BorderKind, BorderKinds } from '@/sieges/map/borders';

/**
 * The walls of the game's siege regions, as `nodes.py barriers` of bdo-map-tiles reads them from the client. The area
 * and the nodes are hints taken from the game's tables, and several borders can have the same ones.
 */
const BORDERS_URL = '/sieges/borders.json';

interface Border {
  name: string;
  kind: BorderKind;
  area: number | null;
  nodes: number[];
  polygon: [number, number][];
}

/** The number in the name of a territory's wall is the game's territory; its castle is what has a name. */
const TERRITORY_NODES = [20, 300, 702, 1152, 13420];

const colorOf = (name: string) => {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) % 360;
  return `hsl(${hash} 85% 62%)`;
};

const escape = (text: string) => text.replace(/[&<>"]/g, (ch) => `&#${ch.charCodeAt(0)};`);

const labelIcon = (title: string, name: string) =>
  L.divIcon({
    className: 'custom-marker',
    html: `<div style="color:${colorOf(name)}" class="-translate-x-1/2 -translate-y-1/2 text-center text-xs leading-tight font-semibold whitespace-nowrap text-shadow-md/90">
      ${escape(title || name)}${title ? `<div class="text-[10px] font-normal opacity-90">${escape(name)}</div>` : ''}
    </div>`,
    iconSize: [0, 0],
  });

function BordersLayer({ kinds }: { kinds: BorderKinds }) {
  const { t, i18n } = useTranslation();
  const toLatLng = useGameToLatLng();
  const [borders, setBorders] = useState<Border[] | null>(null);
  const [failed, setFailed] = useState(false);
  useErrorToast(failed ? t('borders_error') : null);

  useEffect(() => {
    void fetch(BORDERS_URL)
      .then((response) => (response.ok ? (response.json() as Promise<Border[]>) : Promise.reject(response)))
      .then(setBorders, () => setFailed(true));
  }, []);

  const shown = useMemo(() => {
    /** The name of the node or the territory the border is about, if the map knows it. */
    const titleOf = (border: Border) => {
      const territory = /^(\d+)_major/.exec(border.name)?.[1];
      const key = territory
        ? `names.siege.${TERRITORY_NODES[Number(territory)]}`
        : `names.node.${border.nodes.find((id) => i18n.exists(`names.node.${id}`))}`;
      return i18n.exists(key) ? String(t(key as ParseKeys)) : '';
    };
    return (borders ?? [])
      .filter((border) => kinds[border.kind])
      .map((border) => {
        const ring = border.polygon.map(([x, y]) => toLatLng({ x, y }));
        return {
          name: border.name,
          ring,
          centre: L.latLngBounds(ring).getCenter(),
          icon: labelIcon(titleOf(border), border.name),
        };
      });
  }, [borders, kinds, toLatLng, t, i18n]);

  return shown.map(({ name, ring, centre, icon }) => (
    <Fragment key={name}>
      <Polygon positions={ring} interactive={false} pathOptions={{ color: colorOf(name), weight: 2, fill: false }} />
      <Marker position={centre} icon={icon} interactive={false} />
    </Fragment>
  ));
}

export { BordersLayer };
