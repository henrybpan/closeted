import { typeDefaults, typesFor } from './catalog';
import { classify, type Kind } from './classify';
import type { Draft } from './draft';
import { readFabric, readShade } from './productWords';
import { plain } from './text';
import type { Level } from './types';

/** What a shop's page says about a product. Null means it does not say. */
export interface ProductFacts {
  sourceUrl: string;
  name: string | null;
  brand: string | null;
  category: string | null;
  color: string | null;
  material: string | null;
  description: string | null;
  price: { amount: number; currency: string | null } | null;
}
export type Suggested = Partial<Omit<Draft, 'notes'>>;
export interface Suggestion {
  fields: Suggested;
  /** What the wearer still has to fill in, in form order. */
  missing: string[];
}

export const NAME_LIMIT = 60;
export const DETAIL_LIMIT = 60;

function shorten(text: string, limit: number): string {
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit + 1);
  const space = cut.lastIndexOf(' ');
  return cut.slice(0, space > limit / 2 ? space : limit).trim();
}

const level = (n: number): Level => Math.min(5, Math.max(1, n)) as Level;
const WARM = /\b(down|shearling|sherpa|fleece|fur|insulated|thermal|quilted|padded|wool|lambswool|cashmere|merino|mohair|alpaca)\b/;
const COOL = /\b(linen|silk|mesh|seersucker)\b/;
const DRESSY = /\b(silk|satin|velvet|patent|tuxedo)\b/;
const RELAXED = /\b(distressed|ripped|cargo|gym|training)\b/;
/** These already start from a warm level. */
const WARM_ALREADY = new Set(['Wool coat', 'Puffer']);

/** A starting point from the kind of piece, nudged by its fabric. The form says these are estimates. */
function estimateLevels({ category }: Kind, type: string, about: string): Pick<Draft, 'warmth' | 'formality'> {
  const [warmth, formality] = typeDefaults(type);
  const isWarm = WARM.test(about) && category !== 'knitwear' && category !== 'accessories' && !WARM_ALREADY.has(type);
  return {
    warmth: level(warmth + (isWarm ? 1 : 0) - (COOL.test(about) ? 1 : 0)),
    formality: level(formality + (DRESSY.test(about) ? 1 : 0) - (RELAXED.test(about) ? 1 : 0)),
  };
}

const PATTERNED = /\b(striped?|stripes|check|checked|checkered|plaid|tartan|gingham|floral|printed|print|paisley|polka|camo|camouflage|houndstooth|herringbone|leopard|zebra|argyle|fair isle)\b/;
const amountText = (amount: number) => (Number.isInteger(amount) ? String(amount) : amount.toFixed(Math.max(2, (String(amount).split('.')[1] ?? '').length)));

/** Turns a page's facts into form values. Anything the page leaves out stays out and is listed as missing. */
export function suggest(facts: ProductFacts): Suggestion {
  const { name, brand, color: shade, price } = facts;
  const kind = classify([name, facts.category, facts.description]);
  const type = kind && (kind.type ?? typesFor(kind.category)[0] ?? '');
  const color = readShade(shade) ?? readShade(name);
  const fabric = readFabric(facts);
  const about = plain(`${name ?? ''} ${fabric}`);
  const fields: Suggested = {
    ...(name && { name: shorten(name, NAME_LIMIT), ...(kind && { patterned: PATTERNED.test(about) || PATTERNED.test(plain(shade ?? '')) }) }),
    ...(brand && { brand: shorten(brand, DETAIL_LIMIT) }),
    ...(kind && type && { category: kind.category, type, ...estimateLevels(kind, type, about) }),
    ...(color && { color }),
    ...(shade && { shade: shorten(shade, DETAIL_LIMIT) }),
    ...(fabric && { fabric }),
    ...(price && { amount: amountText(price.amount), ...(price.currency && { currency: price.currency }) }),
    link: facts.sourceUrl,
  };
  const gaps: [string, unknown][] = [
    ['name', name], ['brand', brand], [kind ? 'type' : 'category', kind?.type], ['colour', color], ['fabric', fabric], [price ? 'currency' : 'price', price?.currency],
  ];
  return { fields, missing: gaps.filter(([, found]) => !found).map(([label]) => label) };
}
