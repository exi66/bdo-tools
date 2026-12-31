import { CircleIcon, TriangleIcon, XIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * A battle as the game marks it: circle, cross, or triangle for a draw. Lucide draws the cross in half
 * of its box and the circle in most of it, so their boxes differ for the marks to look the same size.
 */
export function ResultMark({ won, className }: { won: boolean | null; className?: string }) {
  const Icon = won === null ? TriangleIcon : won ? CircleIcon : XIcon;
  return (
    <span className={cn('flex size-4 items-center justify-center', className)}>
      <Icon
        aria-hidden
        absoluteStrokeWidth
        strokeWidth={2.25}
        className={cn(
          'shrink-0',
          won === null ? 'size-3 text-muted-foreground' : won ? 'size-3 text-win' : 'size-4.5 text-loss',
        )}
      />
    </span>
  );
}
