import type { Item } from './types';
import { colorInfo, COLORS } from './color';
import { CATEGORIES } from './catalog';

const SYNONYMS: Record<string, string> = {
  tee: 'tshirt', trainer: 'sneaker', kick: 'sneaker', pant: 'trouser', slack: 'trouser',
  jumper: 'sweater', pullover: 'sweater', trench: 'trench', gray: 'grey', oxblood: 'burgundy',
};

/** Lowercase, accent-free text with a few spellings folded together. */
export const plain = (text: string): string =>
  text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\bt[\s-]shirt/g, 'tshirt');

export const stem = (word: string): string => {
  const base = word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word;
  return SYNONYMS[base] ?? base;
};

export const words = (text: string): string[] => plain(text).split(/[^a-z0-9]+/).filter(Boolean);
export const stems = (text: string): string[] => words(text).map(stem);

/** Words that name the garment itself, such as "trench" or "loafers". */
export const garmentWords = (item: Item): Set<string> => {
  const isColor = new Set(COLORS.flatMap((c) => stems(c.label)));
  const fromKnit = item.category === 'knitwear' && item.type !== 'Cardigan' ? ['sweater', 'knit'] : [];
  return new Set([...stems(item.name), ...stems(item.type), ...fromKnit].filter((w) => !isColor.has(w)));
};

export const itemWords = (item: Item): Set<string> =>
  new Set([...garmentWords(item), ...stems(item.name), ...stems(colorInfo(item.color).label), ...stems(item.fabric)]);

const DESCRIPTIVE = new Set([
  ...COLORS.flatMap((c) => words(c.label)),
  ...CATEGORIES.flatMap((c) => c.types.flatMap(words)),
  'khaki', 'stone', 'tan', 'corduroy', 'washed', 'striped', 'vintage', 'old', 'new', 'dark', 'light', 'cream', 'faded', 'silk', 'linen', 'cotton',
  'merino', 'cashmere', 'suede', 'cable', 'checked', 'printed', 'short', 'long', 'cropped', 'my', 'the',
]);

/** "Navy polo" reads "navy polo" mid-sentence, while brand names keep their capital. */
export const midSentence = (name: string): string => {
  const first = words(name)[0];
  return first && DESCRIPTIVE.has(first) ? name.charAt(0).toLowerCase() + name.slice(1) : name;
};

export const capitalise = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

export const joinList = (parts: readonly string[]): string =>
  parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;

export const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
