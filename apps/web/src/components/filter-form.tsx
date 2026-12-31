'use client';

import { SearchIcon, XIcon } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group';

const SubmitContext = createContext<() => void>(() => {});

/** Submits the filter form it is in. */
export const useFilterSubmit = () => useContext(SubmitContext);

const PAUSE_MS = 500;

/** Filters that live in the address: every change of a field opens the page it describes. */
export function FilterForm({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const form = useRef<HTMLFormElement>(null);

  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const opened = useRef<string>(undefined);
  const search = useSearchParams();
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    opened.current = undefined;
  }, [search]);

  // Every page opened is a query to the database, so changes made in a row, such as typing or ticking
  // several classes, open one page: the last one.
  const submit = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => form.current?.requestSubmit(), PAUSE_MS);
  };

  const open = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    clearTimeout(timer.current);
    const params = new URLSearchParams();
    for (const [name, value] of new FormData(event.currentTarget)) if (value) params.append(name, String(value));
    const href = params.size ? `${pathname}?${params}` : pathname;
    // Ticking a class and unticking it again changes nothing.
    if (href === (opened.current ?? window.location.pathname + window.location.search)) return;
    opened.current = href;
    router.replace(href, { scroll: false });
  };

  return (
    <SubmitContext value={submit}>
      {/* It stays under the site header, and the head of the table right under it, so its height is fixed: on a
          phone a row per field, wider one row. */}
      <form
        ref={form}
        onSubmit={open}
        className="sticky top-16 z-20 -my-2 no-scrollbar flex flex-col gap-2 bg-background py-2 sm:h-14 sm:flex-row sm:items-center sm:overflow-x-auto sm:py-0 sm:*:shrink-0"
      >
        {children}
      </form>
    </SubmitContext>
  );
}

/** A text field that applies once typing pauses. */
export function FilterInput({ name, value, placeholder }: { name: string; value: string; placeholder: string }) {
  const submit = useFilterSubmit();
  const [initial] = useState(value);
  const [filled, setFilled] = useState(value !== '');
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);

  // Follows the address, but never overwrites what is being typed.
  useEffect(() => {
    if (!input.current || input.current === document.activeElement) return;
    input.current.value = value;
    setFilled(value !== '');
  }, [value]);

  return (
    <InputGroup className="border-border has-focus-visible:border-ring sm:w-64">
      <InputGroupAddon className="pl-3">
        <SearchIcon />
      </InputGroupAddon>
      <InputGroupInput
        ref={input}
        name={name}
        defaultValue={initial}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(event) => {
          setFilled(event.target.value !== '');
          submit();
        }}
      />
      {filled && (
        <InputGroupAddon align="inline-end" className="pr-2">
          <InputGroupButton
            size="icon-xs"
            aria-label={t('common.clear')}
            onClick={() => {
              if (!input.current) return;
              input.current.value = '';
              setFilled(false);
              submit();
              input.current.focus();
            }}
          >
            <XIcon />
          </InputGroupButton>
        </InputGroupAddon>
      )}
    </InputGroup>
  );
}
