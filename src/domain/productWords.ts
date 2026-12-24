import type { ColorId } from './color';
import { capitalise, joinList, plain } from './text';

const LIGHT = '(?:light|pale|sky|baby|powder|ice|icy|soft)';
const DARK = '(?:dark|deep|night|midnight|ink|navy)';

/** Most exact first. Shops invent shade names, so only words that plainly mean a colour are listed. */
const SHADES: readonly (readonly [ColorId, string])[] = [
  ['navy', `navy|midnight|marine|${DARK} blue|blue ${DARK}`],
  ['denim', 'denim|indigo|(?:light|mid|medium|dark|stone|vintage) wash'],
  ['lightblue', `${LIGHT} blue|blue ${LIGHT}|sky|azure`],
  ['charcoal', 'charcoal|anthracite|graphite|dark gr[ea]y|gr[ea]y dark'],
  ['ivory', 'ivory|cream|ecru|off white|bone|eggshell|oat|oatmeal|vanilla|alabaster'],
  ['olive', 'olive|(?:army|military|khaki) green|moss'],
  ['burgundy', 'burgundy|bordeaux|oxblood|maroon|wine|merlot|claret'],
  ['caramel', 'caramel|cognac|rust|terracotta|toffee|ginger|copper'],
  ['brown', 'brown|chocolate|espresso|mocha|coffee|walnut|tobacco|chestnut'],
  ['sand', 'sand|beige|tan|khaki|camel|stone|taupe|nude'],
  ['teal', 'teal|petrol|turquoise'],
  ['green', 'green|emerald|sage|mint|forest|jade'],
  ['pink', 'pink|rose|blush|fuchsia|magenta'],
  ['purple', 'purple|lilac|lavender|violet|plum|aubergine|mauve'],
  ['red', 'red|scarlet|crimson|cherry|ruby'],
  ['orange', 'orange|coral|apricot|tangerine|peach'],
  ['yellow', 'yellow|mustard|lemon|gold|golden|ochre'],
  ['grey', 'gr[ea]y|silver|slate|ash'],
  ['blue', 'blue|cobalt'],
  ['black', 'black|noir|jet|onyx'],
  ['white', 'white|blanc'],
];
const SHADE_PATTERNS = SHADES.map(([id, words]) => [id, new RegExp(`\\b(?:${words})\\b`)] as const);

/** The closest colour in the closet's palette to a shop's shade name, or null if the name gives nothing away. */
export function readShade(shade: string | null): ColorId | null {
  // "Black/White" is mainly black.
  const parts = plain(shade ?? '').split(/[/,&+|]|\s(?:and|with)\s/).map((p) => p.replace(/[-_]+/g, ' '));
  for (const part of parts) {
    const match = SHADE_PATTERNS.find(([, pattern]) => pattern.test(part));
    if (match) return match[0];
  }
  return null;
}

/** Longer names first, so "merino wool" is not also read as "wool". */
const FABRICS: readonly (readonly [label: string, words: string])[] = [
  ['Faux leather', '(?:faux|vegan|imitation|synthetic|eco) leather|leatherette|polyurethane'], ['Faux fur', 'faux fur'], ['Merino wool', 'merino(?: wool)?'], ['Lambswool', 'lambswool'], ['Cashmere', 'cashmere'],
  ['Shearling', 'shearling'], ['Alpaca', 'alpaca'], ['Mohair', 'mohair'], ['Wool', 'wool'], ['Denim', 'denim'], ['Corduroy', 'corduroy'], ['Canvas', '(?:cotton )?canvas'], ['Cotton', 'cotton'], ['Linen', 'linen|flax'], ['Silk', 'silk'],
  ['Velvet', 'velvet'], ['Satin', 'satin'], ['Suede', 'suede|nubuck'], ['Leather', 'leather|calfskin|lambskin|cowhide'], ['Fleece', 'fleece'], ['Viscose', 'viscose|rayon'], ['Lyocell', 'lyocell|tencel'], ['Modal', 'modal'],
  ['Nylon', 'nylon|polyamide'], ['Polyester', 'polyester'], ['Acrylic', 'acrylic'], ['Rubber', 'rubber'],
];
const FABRIC_FINDERS = FABRICS.map(([label, words]) => [label, new RegExp(`\\b(?:${words})\\b`, 'g')] as const);
const ANY_FABRIC = `(?:${FABRICS.map(([, words]) => words).join('|')})`;
const FABRIC_LIST = `(?:[\\w%-]+ ){0,3}?${ANY_FABRIC}(?:(?:,| and| &) (?:[\\w-]+ ){0,2}?${ANY_FABRIC})*`;
/** Only phrases about what the piece is made of: "in nappa leather and suede", "wool and silk scarf". */
const MADE_OF = [
  new RegExp(`\\b(?:in|from|of|\\d+%) (${FABRIC_LIST})\\b`), new RegExp(`^(?:an? |the |our |this )?(${FABRIC_LIST})(?: [\\w-]+){1,2}(?:\\.|,|$)`),
];
/** Parts nobody sees from the outside. */
const INNER = /\b(?:lining|lined|sole|soles|outsole|insole|midsole|inside|interior|inner|filling|fill|padding|backing|trim|rib|pocket|pocketing|contrast)\b/;
const MAX_FABRICS = 2;

function fabricsIn(text: string): string[] {
  const found: { label: string; at: number }[] = [];
  let left = text;
  for (const [label, find] of FABRIC_FINDERS) {
    const at = left.search(find);
    if (at < 0) continue;
    found.push({ label, at });
    left = left.replace(find, (m) => '_'.repeat(m.length));
  }
  return found.sort((a, b) => a.at - b.at).map((f) => f.label);
}

/** Drops the lining, sole and so on from a composition such as "Upper: leather - Lining: cotton". */
function outerPart(material: string): string {
  let inside = false;
  return plain(material).split(/[;,.|\n]|\s[-–/]\s|(?=\b(?:lining|sole|insole|outsole)\b)/).filter((clause) => {
    if (INNER.test(clause)) inside = true;
    else if (/[a-z]\s*:/.test(clause)) inside = false;
    return !inside;
  }).join(', ');
}

/** A short fabric label from what the shop says the piece is made of, or an empty string. */
export function readFabric({ name, material, description }: { name: string | null; material: string | null; description: string | null }): string {
  const sentences = plain(description ?? '').split(/(?<=[.!?])\s+/).slice(0, 3);
  const phrase = sentences.flatMap((s) => MADE_OF.map((pattern) => pattern.exec(s)?.[1] ?? '')).find(Boolean) ?? '';
  const stated = [...new Set([...fabricsIn(outerPart(material ?? '')), ...fabricsIn(phrase)])];
  const fabrics = (stated.length ? stated : fabricsIn(plain(name ?? ''))).slice(0, MAX_FABRICS);
  return capitalise(joinList(fabrics.map((f, i) => (i ? f.toLowerCase() : f))));
}
