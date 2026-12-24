import type { ColorId } from './color';
import { harmony } from './harmony';
import { isPullover } from './scoring';
import { joinList, midSentence } from './text';
import type { CategoryId, Item, Level } from './types';

type Fits = (item: Item) => boolean;
type Base = 'body' | 'bottom' | 'shoes';
type Status = 'covered' | 'thin' | 'missing';

interface Situation {
  id: string;
  label: string;
  /** What to try in the outfit builder. */
  brief: string;
  body: Fits;
  bottom: Fits;
  shoes: Fits;
  /** Outerwear this situation cannot do without. */
  outer?: { fits: Fits; name: string };
}

const between = (lo: number, hi: number): Fits => (i) => i.formality >= lo && i.formality <= hi;
const type = (pattern: RegExp): Fits => (i) => pattern.test(i.type);
const all = (...tests: Fits[]): Fits => (i) => tests.every((t) => t(i));
const not = (test: Fits): Fits => (i) => !test(i);
const suede: Fits = (i) => /suede/i.test(i.fabric);
const shorts = type(/^Shorts$/);
const summerShoes = type(/^(Sandals|Heels)$/);

const SITUATIONS: readonly Situation[] = [
  { id: 'weekend', label: 'Easy weekends', brief: 'weekend walk, 62 degrees', body: between(1, 3), bottom: all(between(1, 3), not(shorts)), shoes: all(between(1, 4), not(summerShoes)) },
  { id: 'hot', label: 'Hot days', brief: 'picnic, 88 degrees', body: (i) => i.warmth <= 1, bottom: (i) => i.warmth <= 1, shoes: (i) => i.warmth <= 2 && i.formality <= 3 },
  { id: 'cold', label: 'Freezing days', brief: 'walk, 28 degrees', body: (i) => i.warmth >= 3 && i.formality <= 3, bottom: all(between(1, 4), not(shorts)), shoes: not(summerShoes), outer: { fits: (i) => i.warmth >= 5, name: 'heavy winter coat' } },
  { id: 'rain', label: 'Rainy commutes', brief: 'office, 55 degrees, rain', body: between(2, 4), bottom: all(between(2, 4), not(shorts)), shoes: all(not(suede), not(summerShoes)), outer: { fits: type(/^(Trench coat|Raincoat)$/), name: 'rain-ready coat' } },
  { id: 'office', label: 'The office', brief: 'office, 68 degrees', body: between(3, 4), bottom: between(3, 4), shoes: between(3, 4) },
  { id: 'dinner', label: 'Dinner out', brief: 'dinner tonight, 62 degrees', body: between(3, 4), bottom: all(between(2, 4), not(shorts)), shoes: between(3, 5) },
  { id: 'formal', label: 'Formal events', brief: 'wedding, 68 degrees', body: all(between(4, 5), type(/^(Shirt|Blouse|Evening dress)$/)), bottom: between(4, 5), shoes: between(4, 5), outer: { fits: all(type(/^Blazer$/), (i) => i.formality >= 4), name: 'blazer or suit jacket' } },
];

const isBody = (i: Item) => i.category === 'tops' || i.category === 'dresses' || isPullover(i);
const inBase: Record<Base, Fits> = {
  body: isBody, bottom: (i) => i.category === 'bottoms', shoes: (i) => i.category === 'shoes',
};
const BASE_NAME: Record<Base, string> = { body: 'top or dress', bottom: 'trousers', shoes: 'shoes' };
const POOL_LIMIT = 24;

const eligible = (items: readonly Item[], s: Situation, base: Base): Item[] =>
  items.filter((i) => inBase[base](i) && s[base](i)).slice(0, POOL_LIMIT);
const outers = (items: readonly Item[], s: Situation): Item[] =>
  items.filter((i) => i.category === 'outerwear' && (s.outer?.fits(i) ?? false));

/** Top, trousers and shoes that work together; a dress needs only shoes. `must` limits it to looks with that piece. */
function combos(items: readonly Item[], s: Situation, must?: Item): Item[][] {
  const pool = (base: Base) => eligible(must && inBase[base](must) ? [must] : items, s, base);
  const [bodies, bottoms, shoes] = [pool('body'), pool('bottom'), pool('shoes')];
  return bodies.flatMap((body) => {
    const pairs = body.category === 'dresses' ? [[body]] : bottoms.map((b) => [body, b]);
    return pairs.flatMap((pair) => shoes.map((shoe) => [...pair, shoe]));
  }).filter((look) => harmony(look) >= 0);
}

export interface SituationReport { id: string; label: string; brief: string; status: Status; outfits: number; detail: string }

function report(items: readonly Item[], s: Situation): SituationReport {
  const found = combos(items, s).length;
  const coats = s.outer ? outers(items, s).length : null;
  const counts = (['body', 'bottom', 'shoes'] as const).map((base) => ({ base, n: eligible(items, s, base).length }));
  const scarce = counts.reduce((low, c) => (c.n < low.n ? c : low));
  const result = (status: Status, outfits: number, detail: string) => ({ id: s.id, label: s.label, brief: s.brief, status, outfits, detail });

  const missing = [
    ...counts.filter((c) => c.n === 0).map((c) => `suitable ${BASE_NAME[c.base]}`),
    ...(coats === 0 ? [s.outer!.name] : []),
  ];
  if (missing.length) return result('missing', 0, `No ${joinList(missing).replace(' and ', ' or ')} yet.`);
  if (found === 0) return result('missing', 0, 'The pieces you have for this clash in colour.');
  if (coats === 1) return result('thin', found, `Works, but it all rests on one ${s.outer!.name}.`);
  if (found < 4 || scarce.n === 1) {
    return result('thin', found, scarce.n === 1 ? `Works, but only one option for ${BASE_NAME[scarce.base]}.` : 'Only a few combinations work.');
  }
  return result('covered', found, 'Plenty to rotate.');
}

type Basic = [name: string, category: CategoryId, type: string, color: ColorId, fabric: string, warmth: Level, formality: Level];
const BASICS: readonly Basic[] = [
  ['White tee', 'tops', 'T-shirt', 'white', 'Cotton', 1, 2],
  ['Blue jeans', 'bottoms', 'Jeans', 'denim', 'Denim', 2, 2],
  ['White sneakers', 'shoes', 'Sneakers', 'white', 'Leather', 2, 2],
  ['Navy crewneck', 'knitwear', 'Crewneck', 'navy', 'Wool', 3, 3],
  ['White oxford shirt', 'tops', 'Shirt', 'white', 'Cotton', 2, 4],
  ['White dress shirt', 'tops', 'Shirt', 'white', 'Cotton', 2, 5],
  ['Navy blazer', 'outerwear', 'Blazer', 'navy', 'Wool', 3, 5],
  ['Charcoal wool coat', 'outerwear', 'Wool coat', 'charcoal', 'Wool', 5, 4],
  ['Navy puffer', 'outerwear', 'Puffer', 'navy', 'Nylon', 5, 2],
  ['Rain shell', 'outerwear', 'Raincoat', 'olive', 'Nylon', 2, 2],
  ['Grey tailored trousers', 'bottoms', 'Tailored trousers', 'grey', 'Wool', 2, 4],
  ['Navy chinos', 'bottoms', 'Chinos', 'navy', 'Cotton', 2, 3],
  ['Stone shorts', 'bottoms', 'Shorts', 'ivory', 'Linen', 1, 2],
  ['Light linen trousers', 'bottoms', 'Casual trousers', 'ivory', 'Linen', 1, 3],
  ['Black dress shoes', 'shoes', 'Dress shoes', 'black', 'Leather', 2, 5],
  ['Brown leather loafers', 'shoes', 'Loafers', 'brown', 'Leather', 2, 3],
  ['Brown leather boots', 'shoes', 'Boots', 'brown', 'Leather', 3, 3],
  ['Tan sandals', 'shoes', 'Sandals', 'caramel', 'Leather', 1, 2],
];
const STARTERS = 5;
const MAX_ADDITIONS = 5;

const asItem = ([name, category, kind, color, fabric, warmth, formality]: Basic): Item => ({
  id: `basic:${name}`, name, category, type: kind, color, fabric, warmth, formality, patterned: false, notes: '',
  source: 'personal', image: { kind: 'url', url: '' }, createdAt: 0, updatedAt: 0,
});

export interface Addition { name: string; category: CategoryId; color: ColorId; unlocks: number; why: string }

/** How much one new piece would add, counted from outfits it makes with what is already owned. */
function weigh(items: readonly Item[], reports: readonly SituationReport[], basic: Item): Addition & { rank: number } {
  const extended = [basic, ...items];
  const perSituation = SITUATIONS.map((s, index) => {
    if (s.outer && outers(extended, s).length === 0) return { label: s.label, looks: [] as Item[][], opens: false };
    const isNeededCoat = s.outer?.fits(basic) === true && basic.category === 'outerwear';
    const looks = isNeededCoat ? combos(items, s) : combos(items, s, basic).filter((look) => look.includes(basic));
    return { label: s.label, looks, opens: looks.length > 0 && reports[index]!.status === 'missing' };
  });
  const distinct = new Map(perSituation.flatMap((s) => s.looks).map((look) => [look.map((i) => i.id).join('|'), look]));
  const opened = perSituation.filter((s) => s.opens).map((s) => s.label.toLowerCase());
  const tally = new Map<Item, number>();
  for (const look of distinct.values()) for (const i of look) if (i !== basic) tally.set(i, (tally.get(i) ?? 0) + 1);
  const partners = [...tally].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([i]) => `the ${midSentence(i.name)}`);
  const why = opened.length ? `Covers ${joinList(opened)}, which nothing you own covers yet.` : `Goes with ${joinList(partners)}.`;
  return {
    name: basic.name, category: basic.category, color: basic.color,
    unlocks: distinct.size, why, rank: distinct.size + opened.length * 60,
  };
}

function suggestAdditions(items: readonly Item[], reports: readonly SituationReport[]): Addition[] {
  const missing = BASICS.map(asItem).filter((b) => !items.some((i) => i.type === b.type && i.color === b.color));
  const ranked = missing.map((b) => weigh(items, reports, b)).filter((a) => a.unlocks > 0).sort((a, b) => b.rank - a.rank);
  if (ranked.length === 0) {
    const uncovered = missing.filter((b) => !items.some((i) => i.category === b.category));
    return uncovered.slice(0, STARTERS).map((b) => ({
      name: b.name, category: b.category, color: b.color, unlocks: 0, why: 'A good first piece to build around.',
    }));
  }
  // Two coats that fix the same problem are one suggestion.
  const useful = ranked.filter((a, i) => !a.why.startsWith('Covers') || !ranked.slice(0, i).some((o) => o.why === a.why));
  const varied = useful.filter((a, i) => useful.slice(0, i).filter((o) => o.category === a.category).length < 2);
  return varied.slice(0, MAX_ADDITIONS).map(({ rank: _rank, ...addition }) => addition);
}

export interface Usage { item: Item; count: number }
export interface GapReport { situations: SituationReport[]; additions: Addition[]; workhorses: Usage[]; idle: Usage[] }

export function analyseGaps(items: readonly Item[]): GapReport {
  const situations = SITUATIONS.map((s) => report(items, s));
  const looks = new Map(SITUATIONS.flatMap((s) => combos(items, s)).map((look) => [look.map((i) => i.id).join('|'), look]));
  const usage = items
    .filter((i) => Object.values(inBase).some((test) => test(i)))
    .map((item) => ({ item, count: [...looks.values()].filter((look) => look.includes(item)).length }))
    .sort((a, b) => b.count - a.count);
  const enough = usage.length >= 6;
  return {
    situations,
    additions: suggestAdditions(items, situations),
    workhorses: enough ? (['body', 'bottom', 'shoes'] as const).flatMap((base) => usage.find((u) => inBase[base](u.item)) ?? []) : [],
    idle: enough ? usage.slice(-3).reverse() : [],
  };
}
