'use client';

import type { ReactElement, ReactNode } from 'react';
import { Kbd, KbdGroup } from '@/components/ui/kbd';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

/** A tooltip on an element. It is not read out: give an element without text an aria-label too. */
export function Hint({
  label,
  keys,
  children,
}: {
  label: ReactNode;
  /** What does the same from the keyboard, shown after the label. */
  keys?: string[];
  children: ReactElement;
}) {
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent>
        {label}
        {keys && (
          <KbdGroup>
            {keys.map((key) => (
              <Kbd key={key}>{key}</Kbd>
            ))}
          </KbdGroup>
        )}
      </TooltipContent>
    </Tooltip>
  );
}
