'use client';

import { XIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useFilterSubmit } from '@/components/filter-form';
import { Hint } from '@/components/hint';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

type Option = { value: string | null; label: string; icon?: ReactNode };
type Props = { name: string; label: string; options: Option[] };

/** What the field shows: the user's latest choice, or the page's when that changes by other means. */
function useChoice<T>(fromPage: T): [T, (value: T) => void] {
  const submit = useFilterSubmit();
  const key = JSON.stringify(fromPage);
  const [state, setState] = useState({ key, value: fromPage });
  if (state.key !== key) setState({ key, value: fromPage });
  return [
    state.value,
    (value) => {
      setState({ key, value });
      submit();
    },
  ];
}

function Items({ options }: { options: Option[] }) {
  return (
    // The list scrolls inside a ScrollArea, so the popup itself must not.
    <SelectContent alignItemWithTrigger={false} align="start" className="w-auto min-w-(--anchor-width) overflow-hidden">
      <ScrollArea className="*:data-[slot=scroll-area-viewport]:max-h-[min(20rem,var(--available-height))]">
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.icon}
            {option.label}
          </SelectItem>
        ))}
      </ScrollArea>
    </SelectContent>
  );
}

/** A select of a filter form. The option with the value null is sent as an empty string. */
export function FilterSelect(props: Props & { value: string | null; remember?: string }) {
  const { name, label, options, value, remember } = props;
  const [choice, choose] = useChoice(value);
  // Only what the user picks is kept: opening somebody's link does not change it.
  const pick = (next: string | null) => {
    if (remember && next) document.cookie = `${remember}=${next}; path=/; max-age=31536000; samesite=lax`;
    choose(next);
  };
  return (
    <Select modal={false} name={name} value={choice} onValueChange={pick} items={options}>
      <SelectTrigger aria-label={label} className="min-w-28">
        <SelectValue />
      </SelectTrigger>
      <Items options={options} />
    </Select>
  );
}

/** The same with any number of values, each sent under the same name. Nothing chosen means everything. */
export function MultiFilterSelect(props: Props & { values: string[]; placeholder: string }) {
  const { name, label, options, values, placeholder } = props;
  const [choice, choose] = useChoice(values);
  const { t } = useTranslation();
  const summary = (chosen: string[]) => {
    if (!chosen.length) return placeholder;
    const names = chosen.map((value) => options.find((o) => o.value === value)?.label);
    return names.length > 2 ? `${names.slice(0, 2).join(', ')} +${names.length - 2}` : names.join(', ');
  };
  return (
    <div className="relative">
      <Select modal={false} multiple name={name} value={choice} onValueChange={choose}>
        {/* A fixed width, so that choosing does not move what stands next to it. */}
        <SelectTrigger aria-label={label} className="w-72">
          {/* The right padding keeps room for the cross, which lies over the field. */}
          <SelectValue className="min-w-0 pr-9">
            {(chosen: string[]) => <span className="truncate">{summary(chosen)}</span>}
          </SelectValue>
        </SelectTrigger>
        <Items options={options} />
      </Select>
      {/* Over the field, not in it: a button cannot hold another one. */}
      {choice.length > 0 && (
        <Hint label={t('common.clear')}>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="absolute inset-y-0 right-5 my-auto"
            aria-label={t('common.clear')}
            onClick={() => choose([])}
          >
            <XIcon />
          </Button>
        </Hint>
      )}
    </div>
  );
}
