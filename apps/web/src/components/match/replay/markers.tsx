// What stands over the arena.
import { SwordIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ESCAPE, escaping, sampleAt, teamColor, type Fighter, type Moment } from './data';

const FEED_MS = 8000;

/** A circle run out as far as `share` of it is left. */
function Ring({ share, color, rest, className }: { share: number; color: string; rest: string; className: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn('absolute -rotate-90 fill-none stroke-[3]', className)}>
      <circle cx="16" cy="16" r="14.2" stroke={rest} />
      <circle cx="16" cy="16" r="14.2" pathLength="1" strokeDasharray={`${share} 1`} stroke={color} />
    </svg>
  );
}

/** The escape at the top right of a portrait; its ring runs out with it. */
export function Badge({ left }: { left: number }) {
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

export function Portrait({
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
    // The layer over the arena takes no pointer: the button takes it back.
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

/** Who has just killed whom. */
export function KillFeed({ moment: { fighters, kills, left, from, at } }: { moment: Moment }) {
  const feed = kills.filter((k) => k.at_ms >= from && k.at_ms <= at && at - k.at_ms < FEED_MS);
  const side = (name: string) => (fighters.find((f) => f.nickname === name)?.team === left ? 'text-win' : 'text-loss');

  return (
    <ul className="absolute top-2 right-2 z-10 flex flex-col items-end gap-1 lg:right-1/2 lg:translate-x-1/2 lg:items-center">
      {feed.map((k) => (
        <li key={k.seq} className="flex items-center gap-1.5 border bg-card/90 px-2 py-0.5 text-xs font-medium">
          <span className={side(k.killer)}>{k.killer}</span>
          <SwordIcon aria-label="→" className="size-3 rotate-45 text-muted-foreground" />
          <span className={side(k.victim)}>{k.victim}</span>
        </li>
      ))}
    </ul>
  );
}
