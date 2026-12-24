import type { Brief } from './brief';
import { slotOf, SLOTS } from './catalog';
import { explainLook, occasionPhrase } from './explain';
import {
  accessoryScore, isPullover, isRainReady, itemScore, outfitScore, resolvePieces, togetherScore, toPieces,
  upperWarmth, warmthTarget, type Bias, type Outfit,
} from './scoring';
import type { Item, Pieces, Slot } from './types';

export { resolvePieces, warmthTarget } from './scoring';

export interface Suggestion {
  title: string;
  pieces: Pieces;
  reasons: string[];
}
export interface Suggestions {
  looks: Suggestion[];
  caveats: string[];
}
export interface SuggestOptions {
  count: number;
  seed: number;
  held?: Pieces;
  /** Looks already shown; their combinations are avoided while others exist. */
  seen?: readonly Pieces[];
  bias?: Bias;
}

const POOL: Record<Slot, number> = { top: 8, bottom: 7, layer: 7, outer: 6, shoes: 5, dress: 6, accessory: 40 };
/** A look this far below the best one is not worth showing. */
const QUALITY_FLOOR = 60;

/** Stable pseudo-random number in [0, 1) for a string and seed. */
function noise(key: string, seed: number): number {
  let h = 2166136261 ^ seed;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

interface Ranked { item: Item; score: number }
type Pools = Record<Slot, Ranked[]>;

function buildPools(items: readonly Item[], brief: Brief, { seed, held = {}, bias }: SuggestOptions): Pools {
  const poolFor = (slot: Slot): Ranked[] => {
    const inSlot = items.filter((i) => slotOf(i) === slot);
    const kept = inSlot.filter((i) => i.id === held[slot]);
    const wanted = inSlot.filter((i) => brief.wantIds.includes(i.id));
    const allowed = inSlot.filter((i) => !brief.avoidIds.includes(i.id));
    const source = kept.length ? kept : wanted.length ? wanted : allowed;
    return source
      .map((item) => ({ item, score: itemScore(item, brief) + (bias?.get(item.id) ?? 0) + noise(item.id, seed) * 9 }))
      .sort((a, b) => b.score - a.score)
      .slice(0, POOL[slot]);
  };
  return Object.fromEntries(SLOTS.map((slot) => [slot, poolFor(slot)])) as Pools;
}

const isFixed = (slot: Slot, brief: Brief, held: Pieces, pools: Pools): boolean =>
  pools[slot].some(({ item }) => item.id === held[slot] || brief.wantIds.includes(item.id));

interface Candidate { outfit: Outfit; score: number }

function enumerate(pools: Pools, brief: Brief, held: Pieces, seed: number): Candidate[] {
  const fixed = (slot: Slot) => isFixed(slot, brief, held, pools);
  const orNone = (slot: Slot): (Ranked | null)[] => (fixed(slot) ? pools[slot] : [...pools[slot], null]);
  const orMissing = (slot: Slot): (Ranked | null)[] => (pools[slot].length ? pools[slot] : [null]);
  const separates = !fixed('dress');
  const dresses = !fixed('top') && !fixed('bottom');

  const bodies: { parts: Outfit; score: number }[] = [
    ...(separates ? orNone('top').flatMap((top) => orMissing('bottom').map((bottom) => ({
      parts: { ...(top && { top: top.item }), ...(bottom && { bottom: bottom.item }) } as Outfit,
      score: (top?.score ?? 0) + (bottom?.score ?? 0),
    }))) : []),
    ...(dresses ? pools.dress.map((d) => ({ parts: { dress: d.item } as Outfit, score: d.score * 2 })) : []),
  ];

  const found: Candidate[] = [];
  for (const body of bodies) {
    for (const layer of orNone('layer')) {
      const covered = body.parts.top || body.parts.dress || (layer && isPullover(layer.item));
      if (!covered) continue;
      for (const outer of orNone('outer')) {
        for (const shoes of orMissing('shoes')) {
          const outfit: Outfit = {
            ...body.parts,
            ...(layer && { layer: layer.item }), ...(outer && { outer: outer.item }), ...(shoes && { shoes: shoes.item }),
          };
          const own = body.score + (layer?.score ?? 0) + (outer?.score ?? 0) + (shoes?.score ?? 0);
          const key = Object.values(outfit).map((i) => i.id).join('|');
          found.push({ outfit, score: own + togetherScore(outfit, brief) + noise(key, seed) * 5 });
        }
      }
    }
  }
  return found;
}

const COMPARED: readonly [Slot, number][] = [['bottom', 10], ['top', 9], ['layer', 7], ['outer', 8], ['shoes', 5], ['dress', 14]];

function repetition(outfit: Outfit, chosen: readonly Pieces[], seen: readonly Pieces[], held: Pieces): number {
  const body = (p: Pieces) => `${p.top}|${p.layer}|${p.bottom}|${p.dress}`;
  const mine = toPieces(outfit);
  const overlap = chosen.reduce((sum, other) => {
    const shared = COMPARED.reduce(
      (n, [slot, weight]) => n + (mine[slot] && mine[slot] !== held[slot] && mine[slot] === other[slot] ? weight : 0), 0);
    const sameCore = !mine.dress && mine.top === other.top && mine.bottom === other.bottom ? 40 : 0;
    return sum + shared + sameCore;
  }, 0);
  return overlap + (seen.some((other) => body(other) === body(mine)) ? 55 : 0);
}

function pickAccessory(outfit: Outfit, brief: Brief, held: Pieces, pools: Pools, seed: number): Outfit {
  const best = pools.accessory
    .map(({ item }) => ({ item, score: accessoryScore(item, outfit, brief) + noise(`${item.id}${outfit.top?.id}${outfit.bottom?.id}`, seed) * 2 }))
    .sort((a, b) => b.score - a.score)[0];
  if (!best) return outfit;
  return best.score > 2 || isFixed('accessory', brief, held, pools) ? { ...outfit, accessory: best.item } : outfit;
}

function describeGaps(looks: readonly Outfit[], brief: Brief, items: readonly Item[]): string[] {
  const has = (category: Item['category']) => items.some((i) => i.category === category);
  const [best] = looks;
  if (!best) return [];
  const main = [best.top ?? best.layer ?? best.dress, best.bottom, best.shoes].filter((i) => i !== undefined);
  const dressiness = main.reduce((n, i) => n + i.formality, 0) / Math.max(1, main.length);
  const warmest = Math.max(...looks.map(upperWarmth));
  return [
    ...(!has('bottoms') && !has('dresses') ? ['No trousers or skirts in your closet yet, so these looks are only half finished.'] : []),
    ...(!has('shoes') ? ['No shoes in your closet yet. Add a pair and they will be included.'] : []),
    ...(brief.formality >= 4 && dressiness < brief.formality - 0.75
      ? [`Nothing here is quite formal enough for ${occasionPhrase(brief)}. These are the dressiest combinations you own.`] : []),
    ...(warmest < warmthTarget(brief.tempF) - 2.5
      ? ['These may not be warm enough. A heavier coat or knit would help.'] : []),
    ...(brief.rain && !looks.some((l) => l.outer && isRainReady(l.outer)) ? ['No rain-ready coat in these looks, so take an umbrella.'] : []),
  ];
}

export function suggestLooks(items: readonly Item[], brief: Brief, options: SuggestOptions): Suggestions {
  const held = toPieces(resolvePieces(options.held ?? {}, items));
  const pools = buildPools(items, brief, { ...options, held });
  let candidates = enumerate(pools, brief, held, options.seed);
  if (candidates.length === 0) {
    return { looks: [], caveats: ['Add a top, a pullover or a dress to start building outfits.'] };
  }

  const chosen: Outfit[] = [];
  const floor = candidates.reduce((m, c) => Math.max(m, c.score), -Infinity) - QUALITY_FLOOR;
  while (chosen.length < options.count) {
    const worn = chosen.map(toPieces);
    const next = candidates
      .filter((c) => c.score >= floor)
      .reduce<{ pick: Candidate | null; value: number }>((best, c) => {
        const value = c.score - repetition(c.outfit, worn, options.seen ?? [], held);
        return value > best.value ? { pick: c, value } : best;
      }, { pick: null, value: -Infinity }).pick;
    if (!next) break;
    chosen.push(next.outfit);
    candidates = candidates.filter((c) => c !== next);
  }

  const finished = chosen
    .map((outfit) => pickAccessory(outfit, brief, held, pools, options.seed))
    .filter((outfit) => Object.keys(outfit).length > 1);
  if (finished.length === 0) {
    return { looks: [], caveats: ['One piece is a start. Add trousers or shoes and outfits will appear here.'] };
  }
  return {
    looks: finished.map((outfit) => ({ pieces: toPieces(outfit), ...explainLook(outfit, brief) })),
    caveats: describeGaps(finished, brief, items),
  };
}

/** Other pieces for one slot, best match for the rest of the look first. */
export function alternatives(items: readonly Item[], pieces: Pieces, slot: Slot, brief: Brief): Item[] {
  const rest = resolvePieces(replacePiece(pieces, slot, null), items);
  const score = (item: Item) => (slot === 'accessory'
    ? accessoryScore(item, rest, brief) + itemScore(item, brief) * 0.3
    : outfitScore({ ...rest, [slot]: item }, brief));
  return items
    .filter((i) => slotOf(i) === slot && i.id !== pieces[slot])
    .map((item) => ({ item, score: score(item) - (brief.avoidIds.includes(item.id) ? 100 : 0) }))
    .sort((a, b) => b.score - a.score)
    .map(({ item }) => item);
}

/** Puts a piece into a look (or takes it out with null). A dress replaces separates and the reverse. */
export function replacePiece(pieces: Pieces, slot: Slot, id: string | null): Pieces {
  const clears: readonly Slot[] = id === null ? [] : slot === 'dress' ? ['top', 'bottom'] : slot === 'top' || slot === 'bottom' ? ['dress'] : [];
  return Object.fromEntries(
    SLOTS.flatMap((s) => {
      const value = s === slot ? id : clears.includes(s) ? null : pieces[s];
      return value ? [[s, value]] : [];
    }),
  );
}
