// What the picker of items and the list of the chosen ones share.
import type { z } from 'zod';
import type { ShielCatalog } from '@/lib/api/schemas';
import { cn } from '@/lib/utils';

export type CatalogItem = z.infer<typeof ShielCatalog>[number];
export type SelectedItem = { id: number; lvl: number };

const ICON_BASE = 'https://cdn.bdolytics.com/img/';

export interface Option extends SelectedItem {
  key: string;
  icon: string;
  grade: number;
  label: string;
  search: string;
}

/** Цвета качества предмета, как в игре: не часть темы. */
export const GRADES: Record<number, { text: string; border: string }> = {
  3: { text: 'text-yellow-600 dark:text-yellow-500', border: 'border-yellow-500/60' },
  4: { text: 'text-orange-600 dark:text-orange-500', border: 'border-orange-500/60' },
  5: { text: 'text-purple-600 dark:text-purple-500', border: 'border-purple-500/60' },
};

export const keyOf = (item: SelectedItem) => `${item.id}-${item.lvl}`;

export type Props = {
  catalog: CatalogItem[];
  value: SelectedItem[];
  onChange: (next: SelectedItem[]) => void;
  disabled?: boolean;
};

export const optionsOf = (catalog: CatalogItem[]): Option[] =>
  catalog.map((e) => {
    const label = `${e.lvl}: ${e.name}`;
    const { id, lvl, icon, grade } = e;
    return { key: `${id}-${lvl}`, id, lvl, icon, grade, label, search: label.toLowerCase() };
  });

export function ItemIcon({ icon, grade }: { icon?: string; grade: number }) {
  if (!icon) return <div className="size-8 shrink-0 border bg-muted" />;
  return (
    <img
      src={ICON_BASE + icon}
      alt=""
      loading="lazy"
      className={cn('size-8 shrink-0 border object-contain', GRADES[grade]?.border)}
    />
  );
}
