'use client';

// The arena from above: where everyone is, where they came from and where they fell.
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { SwordIcon, XIcon } from 'lucide-react';
import { memo, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ImageOverlay, MapContainer, Marker, Polyline, TileLayer, useMap } from 'react-leaflet';
import { Hint } from '@/components/hint';
import { Button } from '@/components/ui/button';
import { toastError } from '@/lib/toast';
import { cn } from '@/lib/utils';
import { GITHUB_TILE_URL, TILE_BOUNDS, TILE_NATIVE_ZOOM, TILE_URL } from '@/sieges/map/constants';
import { gameToLatLng } from '@/sieges/map/coordinates';
import { Details } from './details';
import { ESCAPE, escapeOf, jumps, placeAt, sampleAt, teamColor, type Fighter, type Moment } from './data';

/** Half of the side of the square of the world around the arena's centre, in game units. */
const VIEW = 7000;
const TRAIL_MS = 3000;
const FEED_MS = 8000;
/** A trail is drawn in parts, each wider and stronger than the one before. */
const TRAIL = [
  { weight: 1.5, opacity: 0.25 },
  { weight: 2.5, opacity: 0.5 },
  { weight: 3.5, opacity: 0.8 },
];
/** Where it is kept between visits whether the sharper picture is wanted; it is unless said otherwise. */
const AI_KEY = 'replay-ai';
/** The size of a portrait: a share of the map's width. */
const PIN = { '--pin': 'max(16px, 4.2cqw)' } as CSSProperties;

type Point = [number, number];

const point = (x: number, z: number): Point => {
  const { lat, lng } = gameToLatLng({ x, y: z });
  return [lat, lng];
};

const spot = (f: Fighter, { step, at }: Pick<Moment, 'step' | 'at'>) => {
  const { x, z } = placeAt(f, step, at);
  return point(x, z);
};

/** The way walked between two moments, broken where somebody was put back to the start. */
function way(f: Fighter, first: number, last: number) {
  const lines: Point[][] = [];
  for (let i = first + 1; i <= last; i++) {
    if (jumps(f, i - 1, i)) continue;
    lines.push([point(f.x[i - 1]!, f.z[i - 1]!), point(f.x[i]!, f.z[i]!)]);
  }
  return lines;
}

/** The trail behind somebody up to the last sample; it is redrawn once a sample, not every frame. */
const Trail = memo(function Trail({ f, start, now, color }: { f: Fighter; start: number; now: number; color: string }) {
  const length = (now - start) / TRAIL.length;
  return TRAIL.map((part, n) => (
    <Polyline
      key={n}
      positions={way(f, Math.round(start + n * length), Math.round(start + (n + 1) * length))}
      pathOptions={{ ...part, color }}
      interactive={false}
    />
  ));
});

/** Where somebody fell. It stays there: its props are plain values, so that frames do not redraw it. */
const Cross = memo(function Cross({ x, z, color }: { x: number; z: number; color: string }) {
  return (
    <Pin at={point(x, z)} layer={1}>
      {/* The icon's lines fill half of its box: the cross is 60% of a portrait. */}
      <XIcon aria-hidden className="size-[calc(var(--pin)*1.2)]" style={{ color }} />
    </Pin>
  );
});

/** The map under the arena: from our server, from GitHub Pages once that fails, and an error if both do. */
function Tiles() {
  const { t } = useTranslation();
  const [spare, setSpare] = useState(false);
  const events = useMemo(
    () => ({
      // The failed address tells the source: tiles asked for before the switch may still answer after it.
      tileerror: ({ tile }: L.TileErrorEvent) => {
        if (tile.src.startsWith(GITHUB_TILE_URL.split('{')[0]!)) toastError(t('match.mapError'));
        else setSpare(true);
      },
    }),
    [t],
  );

  return (
    <TileLayer
      noWrap
      bounds={TILE_BOUNDS}
      url={spare ? GITHUB_TILE_URL : TILE_URL}
      maxNativeZoom={TILE_NATIVE_ZOOM}
      opacity={0.7}
      eventHandlers={events}
    />
  );
}

/**
 * Sharper pictures of the arenas met so far, by their centres: a square of 192 pixels of the level 7 tiles around
 * the centre, made four times as large by Real-ESRGAN (realesrgan-x4plus).
 */
const PICTURES = [
  [533329, 532306],
  [408198, -201471],
  [-170963, -521750],
  [-441737, -541432],
  [454190, -294844],
] as const;

const pictureOf = (arena: { x: number; z: number }) =>
  PICTURES.find(([x, z]) => Math.hypot(x - arena.x, z - arena.z) < 1000);

/** In place of the tiles. */
function Picture({ centre: [x, z] }: { centre: (typeof PICTURES)[number] }) {
  // The corners of the square that was cut, on whole pixels of the tiles: one of them is 100 game units.
  const left = Math.round((34304 + 0.02 * x) / 2) - 96;
  const top = Math.round((36096 - 0.02 * z) / 2) - 96;
  const corner = (px: number, py: number) => point((px * 2 - 34304) / 0.02, (36096 - py * 2) / 0.02);

  return (
    <ImageOverlay
      url={`/arena/maps/${x}_${z}.webp`}
      bounds={[corner(left, top), corner(left + 192, top + 192)]}
      // As dim as the tiles.
      className="brightness-70"
    />
  );
}

/** Keeps the whole arena in view as the map changes its size. */
function Fit({ bounds }: { bounds: Point[] }) {
  const map = useMap();
  useEffect(() => {
    const observer = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
      map.fitBounds(bounds, { animate: false });
    });
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map, bounds]);
  return null;
}

/** The width of the window of details (w-56) and its distance from the sides of the map. */
const WINDOW = 224;
const EDGE = 4;

/**
 * The details of a player, as a popup of a map: centred over their portrait with a tail to it, or under it in the
 * upper half. Near a side the window stops and the tail goes on following.
 */
function Popup({ at, fighter, moment, onClose }: { at: Point; fighter: Fighter; moment: Moment; onClose: () => void }) {
  const map = useMap();
  const { x, y } = map.latLngToContainerPoint(at);
  const size = map.getSize();
  const left = Math.max(EDGE, Math.min(x - WINDOW / 2, size.x - WINDOW - EDGE));
  const above = y > size.y / 2;
  const side = above ? 'bottom' : 'top';

  return (
    <Pin at={at} layer={5}>
      <div className="relative size-0">
        <Details
          fighter={fighter}
          moment={moment}
          onClose={onClose}
          style={{ left: left - x, [side]: 'calc(var(--pin) / 2 + 7px)' }}
        />
        <div
          aria-hidden
          className={cn(
            'absolute -left-1.25 size-2.5 rotate-45 bg-card',
            above ? 'border-r border-b' : 'border-t border-l',
          )}
          style={{ [side]: 'calc(var(--pin) / 2 + 2px)' }}
        />
      </div>
    </Pin>
  );
}

/** An element of ours centred on a point of the map, which Leaflet only has to move. */
function Pin({ at, layer, children }: { at: Point; layer: number; children: ReactNode }) {
  const [element] = useState(() => document.createElement('div'));
  const icon = useMemo(() => L.divIcon({ html: element, className: '', iconSize: [0, 0] }), [element]);
  return (
    <>
      <Marker position={at} icon={icon} zIndexOffset={layer * 10_000} interactive={false} keyboard={false} />
      {createPortal(<div className="absolute -translate-x-1/2 -translate-y-1/2">{children}</div>, element)}
    </>
  );
}

/** A circle run out as far as `share` of it is left. */
function Ring({ share, color, rest, className }: { share: number; color: string; rest: string; className: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn('absolute -rotate-90 fill-none stroke-[3]', className)}>
      <circle cx="16" cy="16" r="14.2" stroke={rest} />
      <circle cx="16" cy="16" r="14.2" pathLength="1" strokeDasharray={`${share} 1`} stroke={color} />
    </svg>
  );
}

/** How long the escape of a fighter still lasts at the moment watched. */
function escaping(f: Fighter, moment: Moment) {
  const escaped = escapeOf(f, moment);
  return escaped === undefined || moment.at < escaped ? 0 : Math.max(0, escaped + ESCAPE.ms - moment.at);
}

/** The escape at the top right of a portrait; its ring runs out with it. */
function Badge({ left }: { left: number }) {
  return (
    <div className="relative size-(--pin)">
      <span className="absolute -top-[20%] -right-[20%] size-[60%] rounded-full bg-black">
        {/* A small file of our own: there is nothing for the image optimizer to do. */}
        {/* oxlint-disable-next-line nextjs/no-img-element */}
        <img src={ESCAPE.icon} alt="V" className="size-full rounded-full" />
        <Ring share={left / ESCAPE.ms} color="#fff" rest="rgb(255 255 255 / 0.25)" className="inset-0 size-full" />
      </span>
    </div>
  );
}

function Portrait({
  fighter,
  moment,
  named,
  onPick,
}: {
  fighter: Fighter;
  moment: Moment;
  named: boolean;
  onPick: (userNo: number) => void;
}) {
  const now = sampleAt(moment, moment.at);

  return (
    // Leaflet takes no pointer on a marker that it does not handle itself: the button takes it back.
    <button
      type="button"
      aria-label={fighter.nickname}
      aria-pressed={named}
      data-pin
      onClick={() => onPick(fighter.user_no)}
      className="pointer-events-auto relative block size-(--pin) cursor-pointer rounded-full after:absolute after:-inset-1.5 after:rounded-full"
    >
      {/* Small files of our own: there is nothing for the image optimizer to do. */}
      {/* oxlint-disable-next-line nextjs/no-img-element */}
      <img
        src={`/portraits/circle_${fighter.class_id}.png`}
        alt=""
        className={cn('size-full rounded-full', escaping(fighter, moment) > 0 && 'opacity-55')}
      />
      {/* The ring is what is left of HP. */}
      <Ring
        share={fighter.hp[now]! / (fighter.maxHp || 1)}
        color={teamColor(fighter.team, moment.left)}
        rest="rgb(0 0 0 / 0.65)"
        className="-top-[12.5%] -left-[12.5%] size-[125%]"
      />
      {named && (
        <span className="absolute bottom-full left-1/2 mb-1 -translate-x-1/2 border bg-card/90 px-1.5 text-xs font-medium whitespace-nowrap text-card-foreground">
          {fighter.nickname}
        </span>
      )}
    </button>
  );
}

export function ReplayMap({
  moment,
  arena,
  selected,
  details,
  onPick,
  onClose,
}: {
  moment: Moment;
  arena: { x: number; z: number };
  selected: number;
  /** Whether what the selected player has is shown over the map. */
  details: boolean;
  onPick: (userNo: number) => void;
  onClose: () => void;
}) {
  const bounds = useMemo(
    () => [point(arena.x - VIEW, arena.z - VIEW), point(arena.x + VIEW, arena.z + VIEW)],
    [arena.x, arena.z],
  );
  const { t } = useTranslation();
  const [ai, setAi] = useState(() => localStorage.getItem(AI_KEY) !== '0');
  useEffect(() => localStorage.setItem(AI_KEY, ai ? '1' : '0'), [ai]);
  const picture = pictureOf(arena);
  const { fighters, kills, left, step, from, at } = moment;
  const now = sampleAt(moment, at);
  const start = Math.max(sampleAt(moment, from), now - TRAIL_MS / step);
  const feed = kills.filter((k) => k.at_ms >= from && k.at_ms <= at && at - k.at_ms < FEED_MS);
  const side = (name: string) => (fighters.find((f) => f.nickname === name)?.team === left ? 'text-win' : 'text-loss');

  return (
    <div className="@container relative min-w-0" style={PIN}>
      <div className="isolate">
        <MapContainer
          className="aspect-square w-full cursor-default! bg-black! font-mono!"
          crs={L.CRS.Simple}
          bounds={bounds}
          zoomSnap={0}
          maxZoom={12}
          // The view is the arena's and stays where it is.
          dragging={false}
          scrollWheelZoom={false}
          doubleClickZoom={false}
          touchZoom={false}
          boxZoom={false}
          keyboard={false}
          zoomControl={false}
          attributionControl={false}
        >
          <Fit bounds={bounds} />
          {ai && picture ? <Picture centre={picture} /> : <Tiles />}
          {/* The dead have no trail. */}
          {fighters.map((f) =>
            f.hp[now] === 0 ? null : (
              <Trail key={f.user_no} f={f} start={start} now={now} color={teamColor(f.team, left)} />
            ),
          )}
          {/* The newest bit of it ends where the portrait is, which moves every frame. */}
          {fighters.map((f) =>
            f.hp[now] === 0 ? null : (
              <Polyline
                key={`head-${f.user_no}`}
                positions={[point(f.x[now]!, f.z[now]!), spot(f, moment)]}
                pathOptions={{ ...TRAIL.at(-1), color: teamColor(f.team, left) }}
                interactive={false}
              />
            ),
          )}
          {kills.map((k) => {
            const victim = fighters.find((f) => f.nickname === k.victim);
            if (!victim || k.at_ms < from || k.at_ms > at) return null;
            const i = sampleAt(moment, k.at_ms);
            return <Cross key={k.seq} x={victim.x[i]!} z={victim.z[i]!} color={teamColor(victim.team, left)} />;
          })}
          {fighters.map((f) =>
            f.hp[now] === 0 ? null : (
              <Pin key={f.user_no} at={spot(f, moment)} layer={f.user_no === selected ? 3 : 2}>
                <Portrait fighter={f} moment={moment} named={!details && f.user_no === selected} onPick={onPick} />
              </Pin>
            ),
          )}
          {/* Over every portrait, or a neighbour's hides it. */}
          {fighters.map((f) => {
            const remaining = f.hp[now] === 0 ? 0 : escaping(f, moment);
            return remaining > 0 ? (
              <Pin key={`escape-${f.user_no}`} at={spot(f, moment)} layer={4}>
                <Badge left={remaining} />
              </Pin>
            ) : null;
          })}
          {details &&
            fighters
              .filter((f) => f.user_no === selected)
              .map((f) => <Popup key={f.user_no} at={spot(f, moment)} fighter={f} moment={moment} onClose={onClose} />)}
        </MapContainer>
      </div>
      <div className="absolute bottom-2 left-2 z-10">
        <Hint label={t(picture ? 'match.aiMap' : 'match.aiMapMissing')}>
          {/* A disabled button takes no pointer, the hint is on what holds it. */}
          <span className="block">
            <Button
              size="xs"
              variant="outline"
              aria-label={t('match.aiMap')}
              aria-pressed={ai && picture !== undefined}
              disabled={!picture}
              onClick={() => setAi(!ai)}
              className="aria-pressed:bg-foreground aria-pressed:text-background aria-pressed:hover:bg-foreground aria-pressed:hover:text-background"
            >
              AI
            </Button>
          </span>
        </Hint>
      </div>
      <ul className="absolute top-2 right-2 z-10 flex flex-col items-end gap-1">
        {feed.map((k) => (
          <li key={k.seq} className="flex items-center gap-1.5 border bg-card/90 px-2 py-0.5 text-xs font-medium">
            <span className={side(k.killer)}>{k.killer}</span>
            <SwordIcon aria-label="→" className="size-3 rotate-45 text-muted-foreground" />
            <span className={side(k.victim)}>{k.victim}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
