import { CLASS_ICONS } from '@/components/class-icons';
import { Hint } from '@/components/hint';
import { classLabel, stanceIcon, stanceLabel } from '@/lib/game';
import type { Language } from '@/lib/i18n';
import { cn } from '@/lib/utils';

/** The game's symbol of a class, as a lucide icon. */
export function ClassIcon({ classId, className }: { classId: number; className?: string }) {
  const Icon = CLASS_ICONS[classId];
  return Icon ? <Icon aria-hidden className={cn('size-5 shrink-0', className)} /> : null;
}

/** The game's symbol of the stance; its name is the hint. */
function StanceIcon({ lng, classId, branch }: { lng: Language; classId: number; branch: number }) {
  const src = stanceIcon(classId, branch);
  // With no stance chosen there is only the class to show.
  if (!src) return <ClassIcon classId={classId} />;
  const name = stanceLabel(lng, classId, branch);
  return (
    <Hint label={name}>
      {/* Small files of our own: there is nothing for the image optimizer to do. */}
      {/* oxlint-disable-next-line nextjs/no-img-element */}
      <img src={src} alt={name} loading="lazy" width={34} height={42} className="h-6 w-5 shrink-0 object-contain" />
    </Hint>
  );
}

/** The symbol of the stance and the name of the class. */
export function ClassName({ lng, classId, branch }: { lng: Language; classId: number; branch: number }) {
  return (
    <span className="inline-flex items-center gap-1.5 align-middle">
      <StanceIcon lng={lng} classId={classId} branch={branch} />
      {classLabel(lng, classId)}
    </span>
  );
}

/** The game's picture of a class: "circle" is a round face, "small" a wide strip as in its rank list. */
export function ClassPortrait({
  classId,
  shape = 'circle',
  className,
}: {
  classId: number;
  shape?: 'circle' | 'small';
  className?: string;
}) {
  return (
    // Small files of our own: there is nothing for the image optimizer to do.
    // oxlint-disable-next-line nextjs/no-img-element
    <img
      src={`/portraits/${shape}_${classId}.png`}
      alt=""
      loading="lazy"
      width={shape === 'circle' ? 66 : 190}
      height={shape === 'circle' ? 66 : 80}
      className={cn('shrink-0', className)}
    />
  );
}
