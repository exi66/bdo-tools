'use client';

// The battle played back from the positions, resources and skills a replay holds.
import {
  ChevronDownIcon,
  ChevronUpIcon,
  KeyboardIcon,
  LocateFixedIcon,
  MaximizeIcon,
  MinimizeIcon,
  PauseIcon,
  PlayIcon,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Hint } from '@/components/hint';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import type { MatchData } from '@/lib/api';
import type { MatchTrack } from '@/lib/api/schemas';
import { clock } from '@/lib/time';
import { cn } from '@/lib/utils';
import { FighterCard } from './card';
import { decode, roundAfter, type Moment, type ReplayMember } from './data';
import { KeysDialog } from './keys-dialog';
import { Timeline } from './timeline';
import { useKeys } from './use-keys';

// three.js is loaded only with the player.
const ReplayScene = dynamic(() => import('./scene').then((m) => m.ReplayScene), {
  loading: () => <Spinner className="mx-auto my-8" />,
});

const SPEEDS = [1, 2, 4];
/** Where the chosen speed is kept between visits, as its times. */
const SPEED_KEY = 'replay-speed';
/** Where what is folded away over the arena is kept between visits. */
const FOLDED_KEY = 'replay-folded';
/** Whether the camera follows the fight, kept between visits. */
const FOLLOW_KEY = 'replay-follow';
type Panel = 'own' | 'other' | 'timeline';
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

  const [follow, setFollow] = useState(() => localStorage.getItem(FOLLOW_KEY) === '1');
  useEffect(() => localStorage.setItem(FOLLOW_KEY, follow ? '1' : '0'), [follow]);
  const [details, setDetails] = useState(false);
  const [help, setHelp] = useState(false);
  const [folded, setFolded] = useState(() => (localStorage.getItem(FOLDED_KEY) ?? '').split(' '));
  useEffect(() => localStorage.setItem(FOLDED_KEY, folded.join(' ')), [folded]);
  const fold = (panel: Panel) =>
    setFolded((now) => (now.includes(panel) ? now.filter((p) => p !== panel) : [...now, panel]));
  // The whole page is asked for the screen and the player covers it: what opens over the page, as hints do, is still
  // seen. Where the browser cannot give the screen, as on an iPhone, the player covers the window.
  const [full, setFull] = useState(false);
  const toggleFull = () => {
    setFull(!full);
    if (!full) document.documentElement.requestFullscreen?.().catch(() => {});
    else if (document.fullscreenElement) void document.exitFullscreen();
  };
  useEffect(() => {
    // Escape leaves the screen without a word to the page but this.
    const left = () => !document.fullscreenElement && setFull(false);
    document.addEventListener('fullscreenchange', left);
    return () => {
      document.removeEventListener('fullscreenchange', left);
      if (document.fullscreenElement) void document.exitFullscreen();
    };
  }, []);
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
  // On a wide screen the controls lie over the arena, which makes room for them.
  const hud = useRef<HTMLDivElement>(null);
  const [covered, setCovered] = useState(0);
  useEffect(() => {
    const element = hud.current!;
    const observer = new ResizeObserver(() =>
      setCovered(getComputedStyle(element).position === 'absolute' ? element.offsetHeight : 0),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  // The camera hears the wheel over the arena alone: what lies on it would scroll the page instead.
  useEffect(() => {
    const box = player.current!;
    const pass = (event: WheelEvent) => {
      const view = box.querySelector('[data-arena] canvas');
      if (!view || event.target === view) return;
      const { left, right, top, bottom } = view.getBoundingClientRect();
      // What is beside the arena, as the controls under it on a phone, scrolls the page as ever.
      if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) return;
      event.preventDefault();
      view.dispatchEvent(new WheelEvent(event.type, event));
    };
    box.addEventListener('wheel', pass, { passive: false });
    return () => box.removeEventListener('wheel', pass);
  }, []);
  const within = (ms: number) => Math.min(to, Math.max(from, ms));
  useKeys(player, {
    toggle,
    fullScreen: toggleFull,
    follow: () => setFollow((value) => !value),
    help: () => setHelp(true),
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
        // A phone has no room for the teams: the arena tells the same, a tap on a portrait at a time.
        'absolute top-2 z-10 hidden w-60 flex-col border border-l-4 bg-card/90 shadow-lg backdrop-blur lg:flex',
        own ? 'left-2 border-l-win' : 'right-2 border-l-loss',
      )}
    >
      <h3 className={cn('text-xs font-medium', own ? 'text-win' : 'text-loss')}>
        <button
          type="button"
          aria-expanded={!folded.includes(own ? 'own' : 'other')}
          onClick={() => fold(own ? 'own' : 'other')}
          className="flex w-full cursor-pointer items-center justify-between gap-2 p-2"
        >
          {t('match.team')} {(own ? left : 1 - left) + 1}
          {folded.includes(own ? 'own' : 'other') ? (
            <ChevronDownIcon aria-hidden className="size-3.5" />
          ) : (
            <ChevronUpIcon aria-hidden className="size-3.5" />
          )}
        </button>
      </h3>
      {fighters
        .filter((f) => (f.team === left) === own && !folded.includes(own ? 'own' : 'other'))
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

  // On a wide screen the arena is the whole player, as high as the screen has room for under the header, and the teams
  // and the controls lie over it. A narrow one is scrolled: the arena as a square, then the controls and the timeline.
  return (
    <div
      ref={player}
      className={cn(
        'flex flex-col gap-2',
        full ? 'fixed inset-0 z-50 bg-black' : 'relative lg:h-[clamp(36rem,100dvh-11rem,64rem)]',
      )}
    >
      <div className={cn('min-h-0', full ? 'h-full' : 'lg:h-full')}>
        <ReplayScene
          moment={moment}
          arena={arena}
          selected={selected}
          details={details}
          covered={covered}
          full={full}
          follow={follow}
          onPick={pick}
          onClose={() => setDetails(false)}
        />
      </div>
      {team(true)}
      {team(false)}

      <div
        ref={hud}
        className={cn(
          'flex min-w-0 flex-col gap-2',
          full
            ? 'absolute inset-x-2 bottom-2 z-10 border bg-card/90 p-2 shadow-lg backdrop-blur'
            : 'lg:absolute lg:inset-x-2 lg:bottom-2 lg:z-10 lg:border lg:bg-card/90 lg:p-2 lg:shadow-lg lg:backdrop-blur',
        )}
      >
        <div className={cn(folded.includes('timeline') && (full ? 'hidden' : 'lg:hidden'))}>
          <Timeline moment={moment} rounds={spans} onSeek={seek} />
        </div>

        {/* As under a video: what plays and how far at the left, the rounds in the middle, the speed at the right. */}
        <div className="flex flex-wrap items-center justify-between gap-3 sm:grid sm:grid-cols-[1fr_auto_1fr]">
          <div className="flex items-center gap-3">
            <Hint label={t(playing ? 'match.pause' : 'match.play')} keys={['Space', 'K']}>
              <Button size="icon-xs" aria-label={t(playing ? 'match.pause' : 'match.play')} onClick={toggle}>
                {playing ? <PauseIcon /> : <PlayIcon />}
              </Button>
            </Hint>
            <span className="font-medium tabular-nums">
              {clock(at - from)} <span className="text-muted-foreground">/ {clock(to - from)}</span>
            </span>
          </div>
          <Hint label={t('match.round')} keys={['Shift+P', 'Shift+N']}>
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
          </Hint>
          <div className="flex items-center gap-2 justify-self-end">
            <Hint label={t('match.speed')} keys={['<', '>']}>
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
            <Hint label={t('match.follow')} keys={['C']}>
              <Button
                size="icon-xs"
                variant="outline"
                aria-label={t('match.follow')}
                aria-pressed={follow}
                className={PRESSED}
                onClick={() => setFollow(!follow)}
              >
                <LocateFixedIcon />
              </Button>
            </Hint>
            {/* A phone has no keyboard. */}
            <div className="flex max-sm:hidden pointer-coarse:hidden">
              <Hint label={t('keys.title')} keys={['?']}>
                <Button size="icon-xs" variant="outline" aria-label={t('keys.title')} onClick={() => setHelp(true)}>
                  <KeyboardIcon />
                </Button>
              </Hint>
            </div>
            <Hint label={t(full ? 'match.exitFullScreen' : 'match.fullScreen')} keys={['F']}>
              <Button
                size="icon-xs"
                variant="outline"
                aria-label={t(full ? 'match.exitFullScreen' : 'match.fullScreen')}
                onClick={toggleFull}
              >
                {full ? <MinimizeIcon /> : <MaximizeIcon />}
              </Button>
            </Hint>
            <Hint label={t(folded.includes('timeline') ? 'match.expand' : 'match.collapse')}>
              <Button
                size="icon-xs"
                variant="outline"
                aria-label={t(folded.includes('timeline') ? 'match.expand' : 'match.collapse')}
                aria-expanded={!folded.includes('timeline')}
                className={cn(!full && 'max-lg:hidden')}
                onClick={() => fold('timeline')}
              >
                {folded.includes('timeline') ? <ChevronUpIcon /> : <ChevronDownIcon />}
              </Button>
            </Hint>
          </div>
        </div>
      </div>
      <KeysDialog open={help} onOpenChange={setHelp} />
    </div>
  );
}
