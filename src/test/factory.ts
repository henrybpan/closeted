import type { Item } from '../domain/types';

let n = 0;
export function makeItem(over: Partial<Item> = {}): Item {
  n += 1;
  return {
    id: `item-${n}`, name: `Item ${n}`, category: 'tops', type: 'T-shirt', color: 'white', fabric: 'Cotton',
    warmth: 1, formality: 2, patterned: false, notes: '', source: 'personal',
    image: { kind: 'url', url: '/x.webp' }, createdAt: n, updatedAt: n, ...over,
  };
}
