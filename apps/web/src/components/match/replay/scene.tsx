'use client';

// The arena in 3D: where everyone is, where they came from and where they fell.
import { XIcon } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { toastError } from '@/lib/toast';
import { cn } from '@/lib/utils';
import { Loader } from '@/sieges/components/loader';
import { Details } from './details';
import { arenaOf, escaping, jumps, placeAt, sampleAt, teamColor, type Fighter, type Moment } from './data';
import { Badge, KillFeed, Portrait } from './markers';
import { Stage, type Spot, type Stroke } from './stage';

/** Where the models of the arenas are, made by bdo-area-extractor. */
const ARENA_URL = process.env.NEXT_PUBLIC_ARENA_URL || '/solare/3d';
const TRAIL_MS = 3000;
/** A trail is drawn in parts, each wider and stronger than the one before. */
const TRAIL = [
  { width: 1.5, opacity: 0.3 },
  { width: 2.5, opacity: 0.6 },
  { width: 3.5, opacity: 0.9 },
];
/** How high over the feet a portrait stands and a trail runs, in game units. */
const HEAD = 400;
const KNEE = 40;
/** The size of a portrait: a share of the view's width, within bounds. */
const PIN = { '--pin': 'clamp(18px, 2.4cqw, 44px)' } as CSSProperties;
/** The width of the window of details (w-56) and its distance from the sides of the view. */
const WINDOW = 224;
const EDGE = 4;
/** From this width the teams stand over the sides of the view, and the window stays between them. */
const WIDE = 900;
const TEAM = 252;

const lift = ([x, y, z]: Spot, by: number): Spot => [x, y + by, z];

const spot = (f: Fighter, { step, at }: Pick<Moment, 'step' | 'at'>): Spot => {
  const { x, y, z } = placeAt(f, step, at);
  return [x, y, z];
};

const sample = (f: Fighter, i: number): Spot => [f.x[i]!, f.y[i]!, f.z[i]!];

/** The dead have neither a trail nor a post. */
const teams = ({ fighters, left }: Pick<Moment, 'fighters' | 'left'>, now: number) =>
  [true, false].map((own) => ({
    color: own ? '--win' : '--loss',
    members: fighters.filter((f) => (f.team === left) === own && f.hp[now] !== 0),
  }));

/** The trails of both teams up to the last sample, part by part: they change only with it. */
function walked({ fighters, left, step, from }: Omit<Moment, 'at' | 'to' | 'kills'>, now: number): Stroke[][] {
  const start = Math.max(sampleAt({ step, fighters }, from), now - TRAIL_MS / step);
  const length = (now - start) / TRAIL.length;

  return teams({ fighters, left }, now).map(({ color, members }) =>
    TRAIL.map((part, n) => {
      const points: Spot[] = [];
      for (const f of members)
        for (let i = Math.round(start + n * length) + 1; i <= Math.round(start + (n + 1) * length); i++) {
          // Broken where somebody was put back to the start.
          if (!jumps(f, i - 1, i)) points.push(lift(sample(f, i - 1), KNEE), lift(sample(f, i), KNEE));
        }
      return { ...part, color, points };
    }),
  );
}

/** The trails with what moves every frame: their tips and the posts the portraits stand on. */
function strokes(moment: Moment, trails: Stroke[][]): Stroke[] {
  const now = sampleAt(moment, moment.at);
  return teams(moment, now).flatMap(({ color, members }, team) => {
    const tip = members.flatMap((f) => [lift(sample(f, now), KNEE), lift(spot(f, moment), KNEE)]);
    const posts = members.flatMap((f) => [spot(f, moment), lift(spot(f, moment), HEAD)]);
    return [
      ...trails[team]!,
      { ...TRAIL.at(-1)!, color, points: tip },
      { width: 1.5, opacity: 0.8, color, points: posts },
    ];
  });
}

/** An element of ours centred on a point of the scene, which three.js only has to move. */
function Pin({ stage, at, order, children }: { stage: Stage; at: Spot; order: number; children: ReactNode }) {
  const [object] = useState(() => {
    const element = document.createElement('div');
    element.className = 'size-0';
    return new CSS2DObject(element);
  });
  useLayoutEffect(() => {
    stage.add(object);
    return () => stage.remove(object);
  }, [stage, object]);
  useLayoutEffect(() => stage.place(object, at, order));
  return createPortal(
    <div className="absolute w-max -translate-x-1/2 -translate-y-1/2">{children}</div>,
    object.element,
  );
}

/**
 * The details of a player: centred over their portrait with a tail to it, or under it in the upper half. Near a side the
 * window stops and the tail goes on following.
 */
function Popup({
  stage,
  fighter,
  moment,
  onClose,
}: {
  stage: Stage;
  fighter: Fighter;
  moment: Moment;
  onClose: () => void;
}) {
  const at = lift(spot(fighter, moment), HEAD);
  const { x, y, width, height } = stage.screen(at);
  const edge = width >= WIDE ? TEAM : EDGE;
  const left = Math.max(edge, Math.min(x - WINDOW / 2, width - WINDOW - edge));
  const above = y > height / 2;
  const side = above ? 'bottom' : 'top';

  return (
    <Pin stage={stage} at={at} order={5}>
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

export function ReplayScene({
  moment,
  arena,
  selected,
  details,
  covered,
  full,
  follow,
  onPick,
  onClose,
}: {
  moment: Moment;
  arena: { x: number; z: number };
  selected: number;
  /** Whether what the selected player has is shown over the view. */
  details: boolean;
  /** How much of the bottom of the view is under the controls, in pixels. */
  covered: number;
  /** Whether the player takes the whole screen. */
  full: boolean;
  /** Whether the camera follows the fight. */
  follow: boolean;
  onPick: (userNo: number) => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const host = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<Stage | null>(null);
  // The share of the model that has come; `null` once there is nothing to wait for.
  const [progress, setProgress] = useState<number | null>(0);
  // Counts the moves of the camera: what is placed by the screen is placed again.
  const [, setView] = useState(0);
  // Until the model says otherwise, the ground is where the first of the fighters stands.
  const [ground] = useState(() => moment.fighters[0]?.y[0] ?? 0);

  useEffect(() => {
    let made: Stage | null = null;
    let gone = false;
    const open = async () => {
      try {
        made = new Stage(host.current!, [arena.x, ground, arena.z], () => setView((n) => n + 1));
      } catch {
        // A browser without WebGL.
        toastError(t('match.noWebgl'));
        return;
      }
      const known = arenaOf(arena);
      try {
        if (!known) throw new Error('an arena not met before');
        await made.load(`${ARENA_URL}/${known[0]}_${known[1]}.glb`, (share) => !gone && setProgress(share));
      } catch {
        if (gone) return;
        made.blank();
        toastError(t('match.noModel'));
      }
      if (!gone) setStage(made);
    };
    void open().finally(() => !gone && setProgress(null));
    return () => {
      gone = true;
      setStage(null);
      made?.dispose();
    };
  }, [arena, ground, t]);

  useEffect(() => stage?.cover(covered), [stage, covered]);

  const { fighters, kills, left, step, from, at } = moment;
  const now = sampleAt(moment, at);
  const trails = useMemo(() => walked({ fighters, left, step, from }, now), [fighters, left, step, from, now]);

  // After the pins have taken their places.
  useLayoutEffect(() => {
    stage?.follow(follow ? fighters.filter((f) => f.hp[now] !== 0).map((f) => spot(f, moment)) : null);
    stage?.draw(strokes(moment, trails));
    stage?.render();
  });

  return (
    <div
      data-arena
      className={cn(
        '@container relative isolate w-full min-w-0 bg-black',
        full ? 'h-full' : 'aspect-square lg:aspect-auto lg:h-full',
      )}
      style={PIN}
    >
      <div ref={host} className="absolute inset-0 overflow-hidden" />
      {progress !== null && (
        <Loader
          label={t('match.loadingArena', {
            percent: progress ? new Intl.NumberFormat(i18n.language, { style: 'percent' }).format(progress) : '…',
          })}
        />
      )}
      {stage && (
        <>
          {kills.map((k) => {
            const victim = fighters.find((f) => f.nickname === k.victim);
            if (!victim || k.at_ms < from || k.at_ms > at) return null;
            return (
              <Pin key={k.seq} stage={stage} at={sample(victim, sampleAt(moment, k.at_ms))} order={1}>
                {/* The icon's lines fill half of its box: the cross is 60% of a portrait. */}
                <XIcon
                  aria-hidden
                  className="size-[calc(var(--pin)*1.2)]"
                  style={{ color: teamColor(victim.team, left) }}
                />
              </Pin>
            );
          })}
          {fighters.map((f) =>
            f.hp[now] === 0 ? null : (
              <Pin
                key={f.user_no}
                stage={stage}
                at={lift(spot(f, moment), HEAD)}
                order={f.user_no === selected ? 3 : 2}
              >
                <Portrait fighter={f} moment={moment} named={!details && f.user_no === selected} onPick={onPick} />
              </Pin>
            ),
          )}
          {/* Over every portrait, or a neighbour's hides it. */}
          {fighters.map((f) => {
            const remaining = f.hp[now] === 0 ? 0 : escaping(f, moment);
            return remaining > 0 ? (
              <Pin key={`escape-${f.user_no}`} stage={stage} at={lift(spot(f, moment), HEAD)} order={4}>
                <Badge left={remaining} />
              </Pin>
            ) : null;
          })}
          {details &&
            fighters
              .filter((f) => f.user_no === selected)
              .map((f) => <Popup key={f.user_no} stage={stage} fighter={f} moment={moment} onClose={onClose} />)}
        </>
      )}
      <KillFeed moment={moment} />
    </div>
  );
}
