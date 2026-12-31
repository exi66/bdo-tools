'use client';

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { EmptyRow, Panel } from '@/components/panel';
import { GRADES, ItemIcon, keyOf, optionsOf, type Props } from '@/components/shiel/item';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';

/** The chosen items as a table. */
export function SelectedItems({ catalog, value, onChange, disabled }: Props) {
  const { t } = useTranslation();
  const byKey = useMemo(() => new Map(optionsOf(catalog).map((o) => [o.key, o])), [catalog]);

  return (
    <Panel className="min-w-0">
      {/* A list of its own height: a long one must not push the page and the save button away. */}
      <ScrollArea className="*:data-[slot=scroll-area-viewport]:max-h-[18.35rem]">
        {value.length === 0 && <EmptyRow>{t('common.empty')}</EmptyRow>}
        {value.map((v) => {
          const opt = byKey.get(keyOf(v));
          return (
            <div
              key={keyOf(v)}
              className="flex items-center gap-3 border-b px-3 py-2 last:border-b-0 hover:bg-foreground/5"
            >
              <ItemIcon icon={opt?.icon} grade={opt?.grade ?? 0} />
              <span className={cn('truncate', GRADES[opt?.grade ?? 0]?.text)}>
                {opt ? opt.label : `${v.lvl}: ${v.id}`}
              </span>
              <Button
                size="icon-sm"
                variant="ghost"
                className="ml-auto shrink-0"
                aria-label={t('shiel.remove')}
                disabled={disabled}
                onClick={() => onChange(value.filter((other) => keyOf(other) !== keyOf(v)))}
              >
                <X />
              </Button>
            </div>
          );
        })}
      </ScrollArea>
    </Panel>
  );
}
