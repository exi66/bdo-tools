'use client';

import { useSyncExternalStore } from 'react';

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
