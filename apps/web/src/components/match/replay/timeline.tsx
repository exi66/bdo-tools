'use client';

// The round on a line: who died and escaped when, as flags over what HP each team had.
import { XIcon } from 'lucide-react';
import { memo, useCallback, useMemo, useState, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Area, AreaChart, XAxis, YAxis } from 'recharts';
import { Hint } from '@/components/hint';
import { ChartContainer, type ChartConfig } from '@/components/ui/chart';
import { clock } from '@/lib/time';
import { cn } from '@/lib/utils';
import { ESCAPE, healthOf, marksOf, packFlags, sampleAt, teamColor, type Moment } from './data';

const CONFIG = { own: { color: 'var(--win)' }, other: { color: 'var(--loss)' } } satisfies ChartConfig;

/** The least height of the line of HP, that of the axis under it and of a row of flags on it. */
const HEIGHT = 128;
const AXIS = 24;
const ROW = 22;

/** A line of HP for each team. Drawn once a round. */
const Health = memo(function Health({
  fighters,
  left,
  step,
  from,
  to,
  height,
}: Pick<Moment, 'fighters' | 'left' | 'step' | 'from' | 'to'> & { height: number }) {
  const first = sampleAt({ fighters, step }, from);
  const data = Array.from({ length: sampleAt({ fighters, step }, to) - first + 1 }, (_, n) => {
    const i = first + n;
    return { ms: i * step, own: healthOf({ fighters, left }, true, i), other: healthOf({ fighters, left }, false, i) };
  });

  return (
    <ChartContainer
      config={CONFIG}
      className="aspect-auto w-full"
      style={{ height }}
      initialDimension={{ width: 1200, height }}
    >
      <AreaChart data={data} margin={{ top: 4, right: 0, bottom: 1, left: 0 }} accessibilityLayer={false}>
        <XAxis dataKey="ms" type="number" domain={[from, to]} allowDataOverflow hide />
        <YAxis type="number" domain={[0, 1]} hide />
        {(['own', 'other'] as const).map((key) => (
          <Area
            key={key}
            dataKey={key}
            stroke={`var(--color-${key})`}
            strokeWidth={2}
            fill={`var(--color-${key})`}
            strokeOpacity={0.5}
            fillOpacity={0.06}
            isAnimationActive={false}
            // Recharts marks the values under the pointer even with no tooltip to go with them.
            activeDot={false}
          />
        ))}
      </AreaChart>
    </ChartContainer>
  );
});

/** The time since the round began, as far apart as their labels have room. */
function Axis({ duration, width }: { duration: number; width: number }) {
  const step = [5, 10, 15, 30, 60].find((seconds) => ((seconds * 1000) / duration) * width >= 64) ?? 120;
  // A label that would run past the end is left out.
  const ticks = Array.from({ length: Math.ceil(duration / (step * 1000)) }, (_, n) => n * step * 1000).filter(
    (ms) => (1 - ms / duration) * width >= 44,
  );

  return (
    <div className="relative h-6 border-t text-xs text-muted-foreground">
      {ticks.map((ms) => (
        <span
          key={ms}
          className="absolute inset-y-0 border-l pl-1 leading-6"
          style={{ left: `${(ms / duration) * 100}%` }}
        >
          {clock(ms)}
        </span>
      ))}
    </div>
  );
}

/** An estimate of a flag's width: its icon, paddings and the nickname in the site's monospaced font. */
const flagWidth = (nickname: string) => 36 + nickname.length * 8;

type Flag = ReturnType<typeof packFlags<ReturnType<typeof marksOf>[number] & { x: number; width: number }>>[number];

/** Drawn once a round: nothing of a flag changes as the round plays. */
const Flags = memo(function Flags({
  flags,
  left,
  from,
  width,
  onSeek,
}: Pick<Moment, 'left' | 'from'> & { flags: Flag[]; width: number; onSeek: (ms: number) => void }) {
  const { t } = useTranslation();

  return (
    <>
      {/* The poles go under every flag, down to the time on the axis. */}
      {flags.map((flag) => (
        <span
          key={`${flag.death}-${flag.fighter.user_no}-${flag.at}`}
          className="pointer-events-none absolute bottom-6 border-l border-dashed opacity-60"
          style={{
            left: Math.min(flag.x, width - 1),
            top: flag.row * ROW + ROW / 2,
            borderColor: teamColor(flag.fighter.team, left),
          }}
        />
      ))}
      {flags.map((flag) => {
        const label = `${t(flag.death ? 'match.timelineDeath' : 'match.timelineEscape')} · ${clock(flag.at - from)}`;
        return (
          <Hint key={`${flag.death}-${flag.fighter.user_no}-${flag.at}`} label={label}>
            <button
              type="button"
              aria-label={`${flag.fighter.nickname} · ${label}`}
              className={cn(
                'absolute flex h-5 cursor-pointer items-center gap-1 border bg-background px-1 text-xs whitespace-nowrap hover:z-10 hover:bg-muted',
                flag.flipped ? 'flex-row-reverse rounded-l-sm border-r-[3px]' : 'rounded-r-sm border-l-[3px]',
              )}
              style={{
                // Held by its pole: the flag is as wide as the whole nickname.
                ...(flag.flipped ? { right: width - flag.x } : { left: flag.x }),
                top: flag.row * ROW + 1,
                // The pole has the colour of the team.
                [flag.flipped ? 'borderRightColor' : 'borderLeftColor']: teamColor(flag.fighter.team, left),
              }}
              // Or the line takes the pointer, and seeks to where it is instead of to the flag.
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => onSeek(flag.at)}
            >
              {flag.death ? (
                <XIcon
                  aria-hidden
                  className="size-4 shrink-0"
                  strokeWidth={3.5}
                  style={{ color: teamColor(flag.fighter.team, left) }}
                />
              ) : (
                // A small file of our own: there is nothing for the image optimizer to do.
                // oxlint-disable-next-line nextjs/no-img-element
                <img src={ESCAPE.icon} alt="" className="size-4 shrink-0 rounded-full brightness-150" />
              )}
              {flag.fighter.nickname}
            </button>
          </Hint>
        );
      })}
    </>
  );
});

export function Timeline({
  moment,
  rounds,
  onSeek,
}: {
  moment: Moment;
  /** Every round that can be watched: the height is that of the most crowded one, the same for all. */
  rounds: { from: number; to: number }[];
  onSeek: (ms: number) => void;
}) {
  const { t } = useTranslation();
  const { fighters, kills, left, step, from, to, at } = moment;
  const [width, setWidth] = useState(0);
  const measure = useCallback((node: HTMLDivElement) => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry!.contentRect.width));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const packed = useMemo(
    () =>
      rounds.map((round) =>
        packFlags(
          marksOf({ fighters, kills, ...round }).map((mark) => ({
            ...mark,
            x: ((mark.at - round.from) / (round.to - round.from)) * width,
            width: flagWidth(mark.fighter.nickname),
          })),
          width,
        ),
      ),
    [rounds, fighters, kills, width],
  );
  const flags = (width && packed[rounds.findIndex((r) => r.from === from)]) || [];
  const rows = width ? Math.max(0, ...packed.flat().map((flag) => flag.row + 1)) : 0;
  const height = Math.max(HEIGHT, rows * ROW + 8);

  const seek = (event: PointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    onSeek(from + Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width)) * (to - from));
  };
  const share = ((at - from) / (to - from)) * 100;

  return (
    <div className="flex flex-col gap-1">
      <p className="text-xs text-muted-foreground">{t('match.timeline')}</p>
      <div
        ref={measure}
        className="relative cursor-crosshair touch-none select-none"
        style={{ height: height + AXIS }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          seek(e);
        }}
        onPointerMove={(e) => {
          if (e.buttons) seek(e);
        }}
      >
        <Health fighters={fighters} left={left} step={step} from={from} to={to} height={height} />
        <Axis duration={to - from} width={width} />
        <Flags flags={flags} left={left} from={from} width={width} onSeek={onSeek} />
        <span
          className="pointer-events-none absolute inset-y-0 w-0.5 bg-foreground"
          style={{ left: `min(${share}%, 100% - 2px)` }}
        />
      </div>
    </div>
  );
}
