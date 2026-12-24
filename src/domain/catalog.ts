import type { CategoryId, Item, Level, Slot } from './types';

interface CategoryInfo {
  id: CategoryId;
  label: string;
  types: readonly string[];
}

export const CATEGORIES: readonly CategoryInfo[] = [
  { id: 'outerwear', label: 'Outerwear', types: ['Jacket', 'Denim jacket', 'Leather jacket', 'Blazer', 'Trench coat', 'Wool coat', 'Raincoat', 'Puffer', 'Gilet'] },
  { id: 'tops', label: 'Shirts & tees', types: ['T-shirt', 'Long-sleeve tee', 'Shirt', 'Polo', 'Blouse', 'Tank top'] },
  { id: 'knitwear', label: 'Knitwear', types: ['Crewneck', 'Chunky knit', 'Half zip', 'Roll neck', 'Cardigan', 'Hoodie', 'Sweatshirt'] },
  { id: 'bottoms', label: 'Trousers & shorts', types: ['Jeans', 'Chinos', 'Tailored trousers', 'Casual trousers', 'Joggers', 'Shorts', 'Skirt'] },
  { id: 'dresses', label: 'Dresses & one-pieces', types: ['Casual dress', 'Evening dress', 'Jumpsuit', 'Dungarees'] },
  { id: 'shoes', label: 'Shoes', types: ['Sneakers', 'Boots', 'Loafers', 'Dress shoes', 'Heels', 'Flats', 'Sandals'] },
  { id: 'accessories', label: 'Accessories', types: ['Belt', 'Cap', 'Beanie', 'Scarf', 'Gloves', 'Bag', 'Sunglasses', 'Tie', 'Watch', 'Jewellery'] },
];

export const CATEGORY_LABEL = Object.fromEntries(
  CATEGORIES.map((c) => [c.id, c.label]),
) as Record<CategoryId, string>;

export const typesFor = (category: CategoryId): readonly string[] =>
  CATEGORIES.find((c) => c.id === category)?.types ?? [];

/** Sensible starting warmth and dress level for a new piece of each type. */
const TYPE_DEFAULTS: Record<string, readonly [Level, Level]> = {
  Jacket: [3, 2], 'Denim jacket': [2, 2], 'Leather jacket': [4, 3], Blazer: [3, 4], 'Trench coat': [3, 4], 'Wool coat': [5, 4],
  Raincoat: [2, 2], Puffer: [5, 2], Gilet: [2, 2],
  'T-shirt': [1, 2], 'Long-sleeve tee': [2, 2], Shirt: [2, 4], Polo: [1, 3], Blouse: [1, 4], 'Tank top': [1, 1],
  Crewneck: [3, 3], 'Chunky knit': [5, 3], 'Half zip': [3, 3], 'Roll neck': [4, 3], Cardigan: [3, 3], Hoodie: [3, 1], Sweatshirt: [3, 1],
  Jeans: [2, 2], Chinos: [2, 3], 'Tailored trousers': [2, 4], 'Casual trousers': [2, 2], Joggers: [2, 1], Shorts: [1, 1], Skirt: [1, 3],
  'Casual dress': [1, 3], 'Evening dress': [2, 5], Jumpsuit: [2, 3], Dungarees: [2, 2],
  Sneakers: [2, 2], Boots: [3, 3], Loafers: [2, 4], 'Dress shoes': [2, 5], Heels: [1, 5], Flats: [1, 3], Sandals: [1, 2],
};
export const typeDefaults = (type: string): readonly [warmth: Level, formality: Level] => TYPE_DEFAULTS[type] ?? [1, 3];

export const LEVELS: readonly Level[] = [1, 2, 3, 4, 5];
export const WARMTH_LABEL: Record<Level, string> = {
  1: 'Very light', 2: 'Light', 3: 'Medium', 4: 'Warm', 5: 'Very warm',
};
export const FORMALITY_LABEL: Record<Level, string> = {
  1: 'Relaxed', 2: 'Casual', 3: 'Smart casual', 4: 'Smart', 5: 'Formal',
};

export const SLOTS: readonly Slot[] = ['outer', 'layer', 'top', 'dress', 'bottom', 'shoes', 'accessory'];
export const SLOT_LABEL: Record<Slot, string> = {
  outer: 'jacket', layer: 'layer', top: 'top', dress: 'dress', bottom: 'trousers', shoes: 'shoes', accessory: 'accessory',
};
export const SLOT_PLURAL: Record<Slot, string> = {
  outer: 'jackets', layer: 'layers', top: 'tops', dress: 'dresses', bottom: 'trousers', shoes: 'shoes', accessory: 'accessories',
};
/** Slots a look can do without. */
export const OPTIONAL_SLOTS: readonly Slot[] = ['outer', 'layer', 'accessory'];

const SLOT_BY_CATEGORY: Record<CategoryId, Slot> = {
  outerwear: 'outer', knitwear: 'layer', tops: 'top', dresses: 'dress', bottoms: 'bottom', shoes: 'shoes', accessories: 'accessory',
};
export const slotOf = (item: Pick<Item, 'category'>): Slot => SLOT_BY_CATEGORY[item.category];
