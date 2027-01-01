'use client';

// The battle played back from the positions, resources and skills a replay holds.
import { PauseIcon, PlayIcon } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Hint } from '@/components/hint';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import type { MatchData } from '@/lib/api';
import type { MatchTrack } from '@/lib/api/schemas';
import { clock } from '@/lib/time';
import { cn } from '@/lib/utils';
import { FighterCard } from './card';
import { decode, roundAfter, type Moment, type ReplayMember } from './data';
import { ReplayMap } from './map';
import { Timeline } from './timeline';
import { useKeys } from './use-keys';

const SPEEDS = [1, 2, 4];
/** Where the chosen speed is kept between visits, as its times. */
const SPEED_KEY = 'replay-speed';
/** The chosen of a group, filled like a pressed button. */
const PRESSED =
  'aria-pressed:bg-foreground aria-pressed:text-background aria-pressed:hover:bg-foreground aria-pressed:hover:text-background';
/** The controls under the timeline are low ones, as high as the play button. */
const SMALL = 'h-7 min-w-7';

export type PlaybackProps = Pick<MatchData, 'rounds' | 'kills'> & {
  track: MatchTrack['data'];
  arena: { x: number; z: number };
  players: ReplayMember[];
  /** The team shown as one's own. */
  left: number;
};

export function Playback({ track, players, rounds, kills, arena, left }: PlaybackProps) {
  const { t } = useTranslation();
  const fighters = useMemo(() => decode(track, players), [track, players]);
  const played = useMemo(() => rounds.filter((r) => r.start_ms !== null && r.end_ms !== null), [rounds]);
  const spans = useMemo(() => played.map((r) => ({ from: r.start_ms!, to: r.end_ms! })), [played]);
  const [number, setNumber] = useState(played[0]?.round);
  const [at, setAt] = useState(played[0]?.start_ms ?? 0);
  const [wanted, setPlaying] = useState(false);
  // The player is only made in the browser, once asked for, so what was kept can be read at once.
  const [speed, setSpeed] = useState(() => Math.max(0, SPEEDS.indexOf(Number(localStorage.getItem(SPEED_KEY)))));
  useEffect(() => localStorage.setItem(SPEED_KEY, String(SPEEDS[speed])), [speed]);
  const [selected, setSelected] = useState(fighters[0]?.user_no ?? 0);

  const [details, setDetails] = useState(false);
  // A press on a portrait chooses the player and shows what they have; another one on the same hides it.
  const pick = (userNo: number) => {
    setDetails(!(details && userNo === selected));
    setSelected(userNo);
  };

  const round = played.find((r) => r.round === number);
  const from = round?.start_ms ?? 0;
  const to = round?.end_ms ?? 0;
  // A round that plays out goes on to the next one; the end of the last one stops it.
  const next = roundAfter(played, number, wanted && at >= to);
  if (next) {
    setNumber(next.round);
    setAt(next.start_ms!);
  }
  const playing = wanted && at < to;
  const moment: Moment = { fighters, kills, left, step: track.step, from, to, at };
  // The cards show samples: they are given a moment that changes only with them.
  const sampled = Math.floor(at / track.step) * track.step;
  const still: Moment = useMemo(
    () => ({ fighters, kills, left, step: track.step, from, to, at: sampled }),
    [fighters, kills, left, track.step, from, to, sampled],
  );

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const passed = Math.max(0, now - last) * SPEEDS[speed]!;
      last = now;
      // A frame may still come after the next round took over: its time is past this one's end and stays.
      setAt((value) => (value < to ? Math.min(to, value + passed) : value));
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, to]);

  const seek = useCallback((ms: number) => {
    setPlaying(false);
    setAt(ms);
  }, []);

  const toggle = () => {
    if (at >= to) setAt(from);
    setPlaying(!playing);
  };

  const player = useRef<HTMLDivElement>(null);
  // Brought up under the header, so that the whole of it is on the screen.
  useEffect(() => {
    // In braces: some browsers give a promise back, which React takes for a clean-up.
    player.current?.closest('section')?.scrollIntoView({ behavior: 'smooth' });
  }, []);
  const within = (ms: number) => Math.min(to, Math.max(from, ms));
  useKeys(player, {
    toggle,
    jump: (ms) => setAt((value) => within(value + ms)),
    go: (share) => setAt(from + share * (to - from)),
    frame: (direction) => {
      if (!playing) setAt((value) => within(value + direction * track.step));
    },
    faster: (direction) => setSpeed((value) => Math.min(SPEEDS.length - 1, Math.max(0, value + direction))),
    // Unlike a press on a round, it goes on playing, as the next video does.
    round: (direction) => {
      const chosen = played[played.findIndex((r) => r.round === number) + direction];
      if (!chosen) return;
      setNumber(chosen.round);
      setAt(chosen.start_ms!);
    },
  });

  // Marked like the teams of the summary.
  const team = (own: boolean) => (
    <div
      className={cn(
        // A phone has no room for the teams: the map tells the same, a tap on a portrait at a time.
        'hidden flex-col border border-l-4 lg:flex lg:w-60 lg:self-center',
        own ? 'border-l-win lg:order-1 lg:justify-self-end' : 'border-l-loss lg:order-3 lg:justify-self-start',
      )}
    >
      <h3 className={cn('border-b px-2 py-2 text-xs font-medium', own ? 'text-win' : 'text-loss')}>
        {t('match.team')} {(own ? left : 1 - left) + 1}
      </h3>
      {fighters
        .filter((f) => (f.team === left) === own)
        .map((f) => (
          <FighterCard
            key={f.user_no}
            fighter={f}
            moment={still}
            selected={f.user_no === selected}
            onSelect={setSelected}
          />
        ))}
    </div>
  );

  // On a wide screen the map is as large as leaves the whole player on it: 22rem is all that is above and below the map.
  // A narrow one is scrolled: the map as wide as it is, then the controls, the timeline and the teams.
  return (
    <div
      ref={player}
      className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(15rem,1fr)_minmax(0,var(--map))_minmax(15rem,1fr)] lg:gap-3 lg:[--map:clamp(16rem,100dvh-22rem,48rem)]"
    >
      <div className="order-1 mx-auto w-full lg:order-2 lg:col-span-1 lg:max-w-(--map)">
        <ReplayMap
          moment={moment}
          arena={arena}
          selected={selected}
          details={details}
          onPick={pick}
          onClose={() => setDetails(false)}
        />
      </div>
      {team(true)}
      {team(false)}

      <div className="order-2 min-w-0 lg:order-4 lg:col-span-3">
        <Timeline moment={moment} rounds={spans} onSeek={seek} />
      </div>

      {/* As under a video: what plays and how far at the left, the rounds in the middle, the speed at the right. */}
      <div className="order-3 flex flex-wrap items-center justify-between gap-3 sm:grid sm:grid-cols-[1fr_auto_1fr] lg:order-5 lg:col-span-3">
        <div className="flex items-center gap-3">
          <Button size="icon-xs" aria-label={t(playing ? 'match.pause' : 'match.play')} onClick={toggle}>
            {playing ? <PauseIcon /> : <PlayIcon />}
          </Button>
          <span className="font-medium tabular-nums">
            {clock(at - from)} <span className="text-muted-foreground">/ {clock(to - from)}</span>
          </span>
        </div>
        <ToggleGroup
          variant="outline"
          spacing={0}
          aria-label={t('match.round')}
          className="max-sm:order-last max-sm:w-full"
          value={[String(number)]}
          onValueChange={([value]) => {
            // Pressing the one already chosen leaves it chosen.
            const chosen = played.find((r) => String(r.round) === value);
            if (!chosen) return;
            setNumber(chosen.round);
            seek(chosen.start_ms!);
          }}
        >
          {played.map((r) => (
            <ToggleGroupItem
              key={r.round}
              value={String(r.round)}
              className={cn(
                PRESSED,
                SMALL,
                'border-b-2 px-3 max-sm:flex-1 max-sm:px-1',
                r.winner_team !== null && (r.winner_team === left ? 'border-b-win' : 'border-b-loss'),
              )}
            >
              {t('match.round')} {r.round}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <div className="justify-self-end">
          <Hint label={t('match.speed')}>
            <ToggleGroup
              variant="outline"
              spacing={0}
              aria-label={t('match.speed')}
              value={[String(speed)]}
              onValueChange={([value]) => value !== undefined && setSpeed(Number(value))}
            >
              {SPEEDS.map((times, i) => (
                <ToggleGroupItem key={times} value={String(i)} className={cn(PRESSED, SMALL, 'px-2.5 tabular-nums')}>
                  ×{times}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </Hint>
        </div>
      </div>
    </div>
  );
}
