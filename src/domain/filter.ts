import { CATEGORIES, CATEGORY_LABEL, FORMALITY_LABEL, WARMTH_LABEL } from './catalog';
import { colorInfo, type ColorId } from './color';
import { plain } from './text';
import type { CategoryId, Item, Level } from './types';

export interface Filters {
  query: string;
  category: CategoryId | 'all';
  color: ColorId | 'all';
  formality: Level | 'all';
}
export const NO_FILTERS: Filters = { query: '', category: 'all', color: 'all', formality: 'all' };

export interface ItemGroup {
  id: CategoryId;
  label: string;
  items: Item[];
}

const haystack = (item: Item): string =>
  plain([item.name, item.type, CATEGORY_LABEL[item.category], colorInfo(item.color).label, item.fabric,
    WARMTH_LABEL[item.warmth], FORMALITY_LABEL[item.formality], item.notes, item.brand ?? '', item.shade ?? ''].join(' '));

export function filterItems(items: readonly Item[], filters: Filters): Item[] {
  const terms = plain(filters.query).split(/\s+/).filter(Boolean);
  return items.filter((item) => {
    if (filters.category !== 'all' && item.category !== filters.category) return false;
    if (filters.color !== 'all' && item.color !== filters.color) return false;
    if (filters.formality !== 'all' && item.formality !== filters.formality) return false;
    const text = haystack(item);
    return terms.every((term) => text.includes(term));
  });
}

export function countByCategory(items: readonly Item[]): Record<CategoryId, number> {
  return Object.fromEntries(
    CATEGORIES.map((c) => [c.id, items.filter((i) => i.category === c.id).length]),
  ) as Record<CategoryId, number>;
}

export const groupItems = (items: readonly Item[]): ItemGroup[] =>
  CATEGORIES.map(({ id, label }) => ({ id, label, items: items.filter((i) => i.category === id) }))
    .filter((group) => group.items.length > 0);

/** Neighbouring groups that fit on one row of the grid share it. */
export function packRows(groups: readonly ItemGroup[], columns: number): ItemGroup[][] {
  const size = (row: readonly ItemGroup[]) => row.reduce((n, g) => n + g.items.length, 0);
  return groups.reduce<ItemGroup[][]>((rows, group) => {
    const last = rows.at(-1);
    return last && size(last) + group.items.length <= columns
      ? [...rows.slice(0, -1), [...last, group]]
      : [...rows, [group]];
  }, []);
}
