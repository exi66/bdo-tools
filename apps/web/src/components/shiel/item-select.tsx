'use client';

import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Check, ChevronDownIcon, Search } from 'lucide-react';
import { GRADES, ItemIcon, keyOf, optionsOf, type Option, type Props } from '@/components/shiel/item';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

const ROW_HEIGHT = 40;

/** A button that opens the whole catalog with a search; it looks like the filters of the statistics. */
export function ItemSelect({ catalog, value, onChange, disabled }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const options = useMemo(() => optionsOf(catalog), [catalog]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => o.search.includes(q)) : options;
  }, [options, query]);
  const selectedKeys = useMemo(() => new Set(value.map(keyOf)), [value]);

  const toggle = (opt: Option) =>
    onChange(
      selectedKeys.has(opt.key) ? value.filter((v) => keyOf(v) !== opt.key) : [...value, { id: opt.id, lvl: opt.lvl }],
    );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            role="combobox"
            disabled={disabled}
            className="w-64 justify-between gap-2 border-border px-4"
          />
        }
      >
        {t('shiel.item')}
        <span className="mr-auto bg-muted px-1.5 py-0.5 font-normal tracking-normal">{value.length}</span>
        <ChevronDownIcon className="text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent className="w-80 gap-0 p-0" align="start">
        <div className="flex items-center gap-2 border-b px-3">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={t('shiel.search')}
            placeholder={t('shiel.search')}
            className="h-10 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </div>

        {filtered.length === 0 ? (
          <div className="py-6 text-center text-sm text-muted-foreground">{t('shiel.empty')}</div>
        ) : (
          // Монтируется заново при каждом открытии — виртуализатор всегда видит свой scroll-элемент.
          <VirtualItemList options={filtered} selectedKeys={selectedKeys} onToggle={toggle} />
        )}
      </PopoverContent>
    </Popover>
  );
}

function VirtualItemList({
  options,
  selectedKeys,
  onToggle,
}: {
  options: Option[];
  selectedKeys: Set<string>;
  onToggle: (opt: Option) => void;
}) {
  const parentRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: options.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 10,
  });

  // Высота под содержимое, но не выше 288px — дальше скроллим.
  const listHeight = Math.min(options.length * ROW_HEIGHT, 288);

  return (
    <div ref={parentRef} className="overflow-y-auto" style={{ height: listHeight }}>
      <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
        {virtualizer.getVirtualItems().map((row) => {
          const opt = options[row.index]!;
          return (
            <button
              type="button"
              key={opt.key}
              aria-pressed={selectedKeys.has(opt.key)}
              onClick={() => onToggle(opt)}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                height: row.size,
                transform: `translateY(${row.start}px)`,
              }}
              className="group flex items-center gap-2 ps-1 pe-2 text-left text-sm hover:bg-accent hover:text-accent-foreground"
            >
              <ItemIcon icon={opt.icon} grade={opt.grade} />
              <span className={cn('truncate', GRADES[opt.grade]?.text)}>{opt.label}</span>
              <Check className="ml-auto size-4 shrink-0 opacity-0 group-aria-pressed:opacity-100" />
            </button>
          );
        })}
      </div>
    </div>
  );
}
