// The window of keys and gestures, one for every tool that has them. Inside a `Dialog`.
import type { ReactNode } from 'react';
import { Kbd, KbdGroup } from '@/components/ui/kbd';
import { DialogFrame } from '@/sieges/components/dialog-frame';

export type KeyRow = [label: string, keys: ReactNode[]];

export function KeysFrame({
  title,
  description,
  sections,
}: {
  title: string;
  /** How to open it again. */
  description: ReactNode;
  /** Titles with their rows; one with no rows is left out. */
  sections: [string, KeyRow[]][];
}) {
  return (
    <DialogFrame title={title} description={description} className="sm:max-w-2xl">
      <div className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
        {sections
          .filter(([, rows]) => rows.length)
          .map(([heading, rows]) => (
            <section key={heading}>
              <h3 className="mb-3 border-b pb-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                {heading}
              </h3>
              <ul className="flex flex-col gap-1.5">
                {rows.map(([label, keys]) => (
                  <li key={label} className="flex items-center justify-between gap-3">
                    <span>{label}</span>
                    <KbdGroup className="shrink-0">
                      {keys.map((key, i) => (
                        <Kbd key={i}>{key}</Kbd>
                      ))}
                    </KbdGroup>
                  </li>
                ))}
              </ul>
            </section>
          ))}
      </div>
    </DialogFrame>
  );
}
