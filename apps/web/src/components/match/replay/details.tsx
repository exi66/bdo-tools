// What the player pressed on the arena has at the moment watched.
import { XIcon } from 'lucide-react';
import { useEffect, useEffectEvent, useRef, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { ClassName } from '@/components/class-name';
import { Hint } from '@/components/hint';
import { useLanguage } from '@/components/use-language';
import { cn } from '@/lib/utils';
import { sampleAt, SERIES, type Fighter, type Moment } from './data';

/** A window by a portrait. Escape, the cross and a press elsewhere on the arena close it; another portrait takes it over. */
export function Details({
  fighter,
  moment,
  style,
  onClose,
}: {
  fighter: Fighter;
  moment: Moment;
  /** Where it stands by the portrait. */
  style: CSSProperties;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  const onOutside = useEffectEvent((event: Event) => {
    if (event instanceof KeyboardEvent) {
      if (event.key === 'Escape') onClose();
      return;
    }
    // A portrait says itself what its press does.
    const target = event.target as Element;
    // The rest of the page is not the window's business: only the arena around it.
    const map = box.current?.closest('[data-arena]');
    if (map?.contains(target) && !box.current?.contains(target) && !target.closest('[data-pin]')) onClose();
  });
  useEffect(() => {
    const listen = (event: Event) => onOutside(event);
    document.addEventListener('pointerdown', listen, true);
    document.addEventListener('keydown', listen);
    return () => {
      document.removeEventListener('pointerdown', listen, true);
      document.removeEventListener('keydown', listen);
    };
  }, []);
  const lng = useLanguage();
  const now = sampleAt(moment, moment.at);

  return (
    <div
      ref={box}
      className="pointer-events-auto absolute flex w-56 cursor-default flex-col gap-1.5 border bg-card/95 p-2 text-left text-xs text-card-foreground"
      style={style}
    >
      <div className="flex items-start gap-2">
        <span className="min-w-0 flex-1">
          <span className={cn('block truncate font-medium', fighter.team === moment.left ? 'text-win' : 'text-loss')}>
            {fighter.nickname}
          </span>
          <span className="block truncate text-muted-foreground">
            <ClassName lng={lng} classId={fighter.class_id} branch={fighter.skill_branch} />
          </span>
        </span>
        <Hint label={t('match.closeDetails')} keys={['Esc']}>
          <button type="button" aria-label={t('match.closeDetails')} onClick={onClose} className="cursor-pointer">
            <XIcon aria-hidden className="size-3.5" />
          </button>
        </Hint>
      </div>
      {SERIES.map((s) => (
        <div key={s.key} className="flex items-center gap-1.5">
          <span className="relative h-1.5 flex-1 bg-muted">
            <span
              className="absolute inset-y-0 left-0"
              style={{ width: `${(fighter[s.key][now]! / (fighter[s.max] || 1)) * 100}%`, background: s.color }}
            />
          </span>
          <span className="w-24 text-right tabular-nums">
            {fighter[s.key][now]} / {fighter[s.max]}
          </span>
        </div>
      ))}
    </div>
  );
}
