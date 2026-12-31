// The items one can watch: the rare part of the market's catalogue, one entry per enhancement level.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const SOURCE = 'https://api.garmoth.com/api/market-alerts/market?region=ru&lang=ru';
/** A saved answer of the source, for when it refuses or is down. */
const SAVED = join(import.meta.dirname, 'market.json');
// The source turns away requests that do not look like a browser's.
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

export type SourceItem = {
  name?: string;
  main_category: number;
  sub_category: number;
  main_key: number;
  grade: number;
  img: string;
  sub_items: { sub_key: number }[];
};
export type CatalogItem = { id: number; lvl: number; name: string; icon: string; grade: number };

/** Categories where only +20 is rare. */
const TOP_ONLY = [1, 5, 10];
/** Accessories that are rare at every level. */
const NAMED = ['лабрескас', 'мертвого бога', 'перчатки тана', 'атора'];

const nameOf = (item: SourceItem) => item.name?.toLowerCase() ?? '';

export function itemMatches(item: SourceItem): boolean {
  const name = nameOf(item);
  const category = item.main_category;
  return (
    item.grade > 2 &&
    (TOP_ONLY.includes(category) ||
      category === 20 ||
      name.includes('черной звезды') ||
      (category === 15 && item.sub_category !== 5 && item.sub_category !== 6) ||
      (category === 15 && NAMED.some((part) => name.includes(part))))
  );
}

export function levelMatches(item: SourceItem, lvl: number): boolean {
  const name = nameOf(item);
  const category = item.main_category;
  return (
    (TOP_ONLY.includes(category) && lvl === 20) ||
    (category === 15 && lvl === 20) ||
    (category === 20 && lvl >= 4) ||
    (name.includes('черной звезды') && lvl > 18) ||
    (category === 15 && NAMED.some((part) => name.includes(part)))
  );
}

export function transform(items: SourceItem[]): CatalogItem[] {
  return items
    .filter(itemMatches)
    .sort((a, b) => a.main_category - b.main_category || a.sub_category - b.sub_category || a.main_key - b.main_key)
    .flatMap((item) =>
      item.sub_items
        .map((sub) => sub.sub_key)
        .filter((lvl) => levelMatches(item, lvl))
        .sort((a, b) => a - b)
        .map((lvl) => ({
          id: item.main_key,
          lvl,
          name: item.name ?? String(item.main_key),
          icon: item.img.toLowerCase(),
          grade: item.grade,
        })),
    );
}

async function load(): Promise<CatalogItem[]> {
  try {
    const response = await fetch(SOURCE, {
      headers: { 'user-agent': USER_AGENT },
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return transform(((await response.json()) as { items: SourceItem[] }).items);
  } catch (error) {
    console.warn(`umaru: the item catalogue is unavailable (${(error as Error).message}), using the saved copy`);
    return transform((JSON.parse(readFileSync(SAVED, 'utf8')) as { items: SourceItem[] }).items);
  }
}

let loaded: Promise<CatalogItem[]> | null = null;

/** Loaded on the first call and kept until the process ends. */
export function loadCatalog(): Promise<CatalogItem[]> {
  loaded ??= load().catch((error: unknown) => {
    loaded = null;
    throw error;
  });
  return loaded;
}
