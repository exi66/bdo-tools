// What the outside sources answer, parsed.

/** A coupon is 12 or 16 latin letters, digits and «!». */
const COUPON = /^(?:[A-Z0-9!]{12}|[A-Z0-9!]{16})$/;

/** The codes of the coupon page (each is in <strong>), without repeats. */
export function parseCoupons(html: string): string[] {
  const codes = [...html.matchAll(/<strong>([\s\S]*?)<\/strong>/gi)].map((match) =>
    match[1]!
      .replace(/<[^>]+>/g, '')
      .trim()
      .toUpperCase(),
  );
  return [...new Set(codes.filter((code) => COUPON.test(code)))];
}

export type Lot = { id: number; lvl: number; price: number; time: number; name: string; key: string };
type WaitEntry = { mainKey: number; chooseKey: number; _pricePerOne: number; _waitEndTime: number; name: string };

/** The answer of GetWorldMarketWaitList. */
export function parseWaitList(body: unknown): Lot[] {
  return ((body as { _waitList?: WaitEntry[] } | null)?._waitList ?? []).map((entry) => ({
    id: entry.mainKey,
    lvl: entry.chooseKey,
    price: entry._pricePerOne,
    time: entry._waitEndTime,
    name: entry.name,
    key: `${entry.mainKey}-${entry.chooseKey}-${entry._waitEndTime}`,
  }));
}

export function newLots(before: Lot[], now: Lot[]): Lot[] {
  const known = new Set(before.map((lot) => lot.key));
  return now.filter((lot) => !known.has(lot.key));
}

/** For Discord's <t:...> tags. */
export const unixSeconds = (ms: number) => Math.floor(ms / 1000);
