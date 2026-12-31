'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { Hint } from '@/components/hint';

const subscribe = () => () => {};

/**
 * A moment in the time zone of whoever is looking. The server does not know it, so until the page is
 * in the browser the place is kept empty instead of showing another zone's time.
 */
export function LocalTime({ value, lng }: { value: string; lng: string }) {
  const inBrowser = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const date = new Date(value);
  return (
    <time dateTime={date.toISOString()}>
      {inBrowser ? new Intl.DateTimeFormat(lng, { dateStyle: 'short', timeStyle: 'short' }).format(date) : '…'}
    </time>
  );
}

const UNITS = [
  ['day', 86_400],
  ['hour', 3600],
  ['minute', 60],
  ['second', 1],
] as const;

/**
 * "In 5 minutes", counting down as in Discord; the exact time is in the tooltip. Empty on the server, whose
 * clock is not the viewer's.
 */
export function RelativeTime({ value, lng }: { value: string; lng: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);

  const date = new Date(value);
  if (now === null) return <time dateTime={date.toISOString()}>…</time>;

  const seconds = Math.round((date.getTime() - now) / 1000);
  // The largest unit that fits at least once; seconds when none does.
  const [unit, size] = UNITS.find(([, size]) => Math.abs(seconds) >= size) ?? UNITS[3];
  return (
    <Hint label={new Intl.DateTimeFormat(lng, { dateStyle: 'short', timeStyle: 'medium' }).format(date)}>
      <time dateTime={date.toISOString()}>
        {new Intl.RelativeTimeFormat(lng).format(Math.trunc(seconds / size), unit)}
      </time>
    </Hint>
  );
}
