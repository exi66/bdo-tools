// One player at the moment watched: who, what is left, and whether the escape is still there.
import { memo } from 'react';
import { ClassName, ClassPortrait } from '@/components/class-name';
import { useLanguage } from '@/components/use-language';
import { cn } from '@/lib/utils';
import { ESCAPE, escapeOf, sampleAt, SERIES, type Fighter, type Moment } from './data';

/** The game's icon: a ring runs out around it while the escape lasts, and it is grey once spent. */
function EscapeIcon({ left }: { left: number | null }) {
  const running = left !== null && left > 0;
  return (
    <span className="relative grid size-8 shrink-0 place-items-center">
      {/* A small file of our own: there is nothing for the image optimizer to do. */}
      {/* oxlint-disable-next-line nextjs/no-img-element */}
      <img
        src={ESCAPE.icon}
        alt="V"
        width={44}
        height={44}
        className={cn('size-6 rounded-full', left !== null && !running && 'opacity-40 grayscale')}
      />
      {running && (
        <svg viewBox="0 0 32 32" aria-hidden className="absolute inset-0 -rotate-90 fill-none stroke-[3]">
          <circle cx="16" cy="16" r="14" className="stroke-foreground/20" />
          <circle
            cx="16"
            cy="16"
            r="14"
            pathLength="1"
            strokeDasharray={`${left / ESCAPE.ms} 1`}
            className="stroke-foreground"
          />
        </svg>
      )}
    </span>
  );
}

/** Redrawn when its moment changes, which is once a sample. */
export const FighterCard = memo(function FighterCard({
  fighter,
  moment,
  selected,
  onSelect,
}: {
  fighter: Fighter;
  moment: Moment;
  selected: boolean;
  onSelect: (userNo: number) => void;
}) {
  const lng = useLanguage();
  const now = sampleAt(moment, moment.at);
  const dead = fighter.hp[now] === 0;
  const escaped = escapeOf(fighter, moment);
  const left = escaped === undefined || moment.at < escaped ? null : escaped + ESCAPE.ms - moment.at;
  const share = (value: number, max: number) => `${(value / (max || 1)) * 100}%`;
  const [health, ...resources] = SERIES;

  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={() => onSelect(fighter.user_no)}
      className={cn(
        'flex cursor-pointer flex-col gap-1 border-b p-2 text-left last:border-b-0',
        selected ? 'bg-foreground/10 hover:bg-foreground/15' : 'bg-card hover:bg-foreground/5',
        dead && 'opacity-45 grayscale',
      )}
    >
      <span className="flex items-center gap-1.5">
        <ClassPortrait classId={fighter.class_id} className="size-9 lg:[@media(max-height:820px)]:size-7" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{fighter.nickname}</span>
          <span className="block truncate text-xs text-muted-foreground lg:[@media(max-height:820px)]:hidden">
            <ClassName lng={lng} classId={fighter.class_id} branch={fighter.skill_branch} />
          </span>
        </span>
        <EscapeIcon left={left} />
      </span>
      <span className="relative block h-4 bg-muted">
        <span
          className="absolute inset-y-0 left-0"
          style={{ width: share(fighter.hp[now]!, fighter.maxHp), background: health.color }}
        />
        <span className="absolute inset-0 text-center text-[0.6875rem] leading-4 font-semibold text-white tabular-nums [text-shadow:0_0_3px_#000]">
          {!dead && fighter.hp[now]}
        </span>
      </span>
      {resources.map((s) => (
        <span key={s.key} className="relative block h-1.5 bg-muted">
          <span
            className="absolute inset-y-0 left-0"
            style={{ width: share(fighter[s.key][now]!, fighter[s.max]), background: s.color }}
          />
        </span>
      ))}
    </button>
  );
});
