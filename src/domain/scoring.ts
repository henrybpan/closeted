import type { Brief } from './brief';
import { slotOf, SLOTS } from './catalog';
import { harmony } from './harmony';
import type { Item, Pieces, Slot } from './types';

export type Outfit = Partial<Record<Slot, Item>>;
/** Extra points per item id, used by packing to favour what is already in the bag. */
export type Bias = ReadonlyMap<string, number>;

const isRainproof = (item: Item) => /^(Trench coat|Raincoat)$/.test(item.type);
const isSuede = (item: Item) => /suede/i.test(item.fabric);
export const isRainReady = isRainproof;
/** A knit that can be worn with nothing visible underneath. */
export const isPullover = (item: Item) => item.category === 'knitwear' && item.type !== 'Cardigan';

/** Combined warmth wanted from everything on the upper body. */
export const warmthTarget = (tempF: number): number => Math.min(11, Math.max(1, (85 - tempF) / 5));

export const upperWarmth = (o: Outfit): number =>
  [o.top, o.layer, o.outer, o.dress].reduce((sum, item) => sum + (item?.warmth ?? 0), 0);

function weatherFit(item: Item, brief: Brief): number {
  const { tempF, rain, snow } = brief;
  let score = 0;
  if (item.type === 'Shorts') score += tempF < 66 ? -40 : tempF >= 75 && brief.formality <= 2 ? 14 : 0;
  if (item.type === 'Sandals' && tempF < 68) score -= 30;
  if (item.type === 'Boots' && tempF > 80) score -= 14;
  if (item.type === 'Puffer' && tempF > 50) score -= 20;
  if (item.category === 'bottoms' && tempF > 80) score -= (item.warmth - 1) * 5;
  if ((item.category === 'outerwear' || item.category === 'knitwear') && tempF >= 78) score -= 30;
  if (rain) {
    if (isSuede(item)) score -= 30;
    if (isRainproof(item)) score += 14;
    if (item.type === 'Leather jacket') score -= 12;
    if (item.type === 'Boots') score += 8;
  }
  if (snow && item.category === 'shoes') score += item.type === 'Boots' ? 14 : -14;
  return score;
}

function activityFit(item: Item, brief: Brief): number {
  if (brief.occasion !== 'sport' && brief.occasion !== 'hike') return 0;
  if (item.category === 'shoes') return /^(Sneakers|Boots)$/.test(item.type) ? 8 : -25;
  if (item.type === 'Tailored trousers' || item.type === 'Blazer') return -30;
  if (item.type === 'Joggers' || item.type === 'Shorts') return 8;
  return 0;
}

export function itemScore(item: Item, brief: Brief): number {
  const gap = brief.formality - item.formality;
  const underdressed = brief.formality >= 4 && gap > 0 ? gap * 4 : 0;
  const shortsAtDinner = item.type === 'Shorts' && brief.formality >= 3 ? 40 : 0;
  return weatherFit(item, brief) + activityFit(item, brief) - 6 * Math.abs(gap) ** 1.5 - underdressed - shortsAtDinner;
}

function layeringFit({ top, layer, outer }: Outfit): number {
  let score = 0;
  if (!top && layer) score -= 3;
  if (layer?.type === 'Hoodie' && (top?.type === 'Shirt' || top?.type === 'Blouse')) score -= 10;
  if (layer && top?.type === 'Polo') score -= 6;
  if (layer?.type === 'Hoodie' && outer?.type === 'Blazer') score -= 8;
  return score;
}

/** Score for how the pieces work together, on top of their individual fit. */
export function togetherScore(outfit: Outfit, brief: Brief): number {
  const main = [outfit.outer, outfit.layer, outfit.top, outfit.dress, outfit.bottom, outfit.shoes].filter((i) => i !== undefined);
  const levels = main.map((i) => i.formality);
  const spread = levels.length ? Math.max(...levels) - Math.min(...levels) : 0;
  const drift = upperWarmth(outfit) - warmthTarget(brief.tempF);
  const comfort = drift > 0 ? -5 * Math.max(0, drift - 1) ** 1.2 : -6 * Math.max(0, -drift - 1) ** 1.3;
  return harmony(main) + comfort + layeringFit(outfit) - Math.max(0, spread - 1) * 6;
}

export const outfitScore = (outfit: Outfit, brief: Brief): number =>
  Object.values(outfit).reduce((sum, item) => sum + (item ? itemScore(item, brief) : 0), 0) + togetherScore(outfit, brief);

const LEATHER_BROWNS = new Set(['brown', 'caramel', 'burgundy']);

/** Accessories are optional, so only a positive score earns a place. */
export function accessoryScore(item: Item, outfit: Outfit, brief: Brief): number {
  const { tempF, formality, rain } = brief;
  const close = 4 - 3 * Math.abs(formality - item.formality);
  switch (item.type) {
    case 'Belt': {
      if (!outfit.bottom || /^(Shorts|Joggers|Skirt)$/.test(outfit.bottom.type) || formality < 2) return -20;
      if (!outfit.shoes || outfit.shoes.type === 'Sneakers') return 0;
      const both = LEATHER_BROWNS.has(item.color) === LEATHER_BROWNS.has(outfit.shoes.color);
      return both ? 12 : -10;
    }
    case 'Cap': return formality <= 2 && !brief.evening ? 1 : -20;
    case 'Beanie': case 'Gloves': return tempF < 45 && formality <= 3 ? 9 : -20;
    case 'Scarf': return tempF < 52 ? 9 : -20;
    case 'Sunglasses': return tempF >= 68 && !rain && !brief.evening ? 5 : -20;
    case 'Tie': return formality >= 4 && outfit.top?.type === 'Shirt' ? (formality === 5 ? 12 : 1) : -20;
    default: return close;
  }
}

export function resolvePieces(pieces: Pieces, items: readonly Item[]): Outfit {
  const byId = new Map(items.map((i) => [i.id, i]));
  const entries = SLOTS.flatMap((slot) => {
    const item = byId.get(pieces[slot] ?? '');
    return item && slotOf(item) === slot ? [[slot, item] as const] : [];
  });
  return Object.fromEntries(entries);
}

export const toPieces = (outfit: Outfit): Pieces =>
  Object.fromEntries(SLOTS.flatMap((slot) => (outfit[slot] ? [[slot, outfit[slot].id]] : [])));
