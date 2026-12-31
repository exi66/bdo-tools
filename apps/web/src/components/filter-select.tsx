'use client';

import { SearchIcon, XIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useFilterSubmit } from '@/components/filter-form';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from '@/components/ui/combobox';
import { InputGroupAddon } from '@/components/ui/input-group';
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

/** An outlined button with the chosen value beside the name; its width is fixed, so choosing moves nothing. */
const TRIGGER = buttonVariants({
  variant: 'outline',
  className: 'w-full justify-between gap-2 border-border px-4 sm:w-64',
});
const CHOSEN = 'mr-auto max-w-30 truncate bg-muted px-1.5 py-0.5 font-normal tracking-normal normal-case';

/** A select of a filter form. The option with the value null is sent as an empty string. */
export function FilterSelect(props: Props & { value: string | null }) {
  const { name, label, options, value } = props;
  const [choice, choose] = useChoice(value);
  return (
    <Select modal={false} name={name} value={choice} onValueChange={choose} items={options}>
      <SelectTrigger aria-label={label} className={TRIGGER}>
        {label}
        <SelectValue className={CHOSEN} />
      </SelectTrigger>
      <Items options={options} />
    </Select>
  );
}

/** The same with any number of values, found by typing. Nothing chosen means everything. */
export function MultiFilterSelect(props: Props & { values: string[]; search: string }) {
  const { name, label, options, values, search } = props;
  const [choice, choose] = useChoice(values);
  const { t } = useTranslation();
  const option = new Map(options.map((o) => [o.value, o]));
  const names = choice.map((value) => option.get(value)?.label);
  return (
    <div className="relative w-full sm:w-64">
      <Combobox
        multiple
        name={name}
        value={choice}
        onValueChange={choose}
        items={options.map((o) => o.value as string)}
        itemToStringLabel={(value: string) => option.get(value)?.label ?? value}
      >
        <ComboboxTrigger aria-label={label} className={TRIGGER}>
          {label}
          <span className={CHOSEN}>{names.length > 2 ? names.length : names.join(', ') || t('common.all')}</span>
        </ComboboxTrigger>
        {/* The search is the head of the list, with a line under it, not a field floating inside. */}
        <ComboboxContent className="min-w-(--anchor-width) *:data-[slot=input-group]:m-0 *:data-[slot=input-group]:h-10 *:data-[slot=input-group]:border-b-border! *:data-[slot=input-group]:px-3">
          <ComboboxInput showTrigger={false} placeholder={search}>
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
          </ComboboxInput>
          <ComboboxEmpty>{t('common.empty')}</ComboboxEmpty>
          <ComboboxList>
            {(value: string) => (
              <ComboboxItem key={value} value={value}>
                {option.get(value)?.icon}
                {option.get(value)?.label}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      {/* Over the field, not in it: a button cannot hold another one. */}
      {choice.length > 0 && (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="absolute inset-y-0 right-9 my-auto"
          aria-label={t('common.clear')}
          onClick={() => choose([])}
        >
          <XIcon />
        </Button>
      )}
    </div>
  );
}
