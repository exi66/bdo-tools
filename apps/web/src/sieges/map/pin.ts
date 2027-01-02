// Leaflet takes HTML, so the drawings are taken as text here: rendering components to it would ship React's renderer.
import castle from '@/assets/map/castle.svg?raw';
import node from '@/assets/map/node.svg?raw';

const TAIL =
  'M60.8662 135.5C60.4813 136.167 59.5187 136.167 59.1338 135.5L52.2061 123.5C51.8212 122.833 52.3025 122 53.0723 122L66.9277 122C67.6975 122 68.1788 122.833 67.7939 123.5L60.8662 135.5Z';

/** The square with a tail that a castle or a node stands in. */
function pin(glyph: string, fill: string, stroke: string) {
  const placed = glyph.replace(
    '<svg',
    '<svg x="7.635" y="7.635" width="104.71" height="104.71" color="black" opacity="0.8"',
  );
  return `<svg viewBox="0 0 120 139" class="h-full w-full">
    <g fill="${fill}" stroke="${stroke}" stroke-width="2" stroke-linejoin="round">
      <rect x="1" y="1" width="118" height="118" rx="19" />
      <path d="${TAIL}" />
    </g>
    ${placed}
  </svg>`;
}

export const CASTLE_PIN = pin(castle, '#A76363', '#F51D2C');
export const NODE_PIN = pin(node, '#A78363', '#FFA800');
