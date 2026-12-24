import { plain } from './text';
import type { CategoryId } from './types';

/** `type` is null when the words name a category but not which kind, such as "shoes". */
export interface Kind { category: CategoryId; type: string | null }

const KNIT = String.raw`(?: (?:sweater|jumper|pullover|top|fleece|sweatshirt|cardigan))?`;

/** Written for `plain` text, where hyphens have become spaces. Longer phrases beat the shorter ones inside them. */
const RULES: readonly (readonly [words: string, category: CategoryId, type: string | null])[] = [
  ['(?:biker|moto|motorcycle|leather|suede|shearling)(?: \\w+)? jackets?', 'outerwear', 'Leather jacket'],
  ['(?:denim|jean|trucker) jackets?', 'outerwear', 'Denim jacket'],
  ['jackets?|bombers?|overshirts?|shackets?|blousons?|windbreakers?|anoraks?', 'outerwear', 'Jacket'],
  ['blazers?|sport coats?|suit jackets?|tuxedo jackets?', 'outerwear', 'Blazer'],
  ['trench(?: coats?)?|macs?|mackintosh', 'outerwear', 'Trench coat'],
  ['coats?|overcoats?|peacoats?|pea coats?|topcoats?|duffle coats?', 'outerwear', 'Wool coat'],
  ['raincoats?|rain (?:jackets?|coats?)|waterproof jackets?|shell jackets?', 'outerwear', 'Raincoat'],
  ['parkas?|puffers?|(?:puffer|down|padded|quilted) (?:jackets?|coats?)', 'outerwear', 'Puffer'],
  ['gilets?|vests?|waistcoats?|(?:puffer|down) vests?', 'outerwear', 'Gilet'],
  ['outerwear', 'outerwear', null],
  ['tshirts?|t shirts?|tees?', 'tops', 'T-shirt'],
  ['long sleeve(?:d)? (?:tshirts?|t shirts?|tees?|tops?)|breton(?: tops?)?', 'tops', 'Long-sleeve tee'],
  ['shirts?|button (?:downs?|ups?)|(?:oxford|dress|flannel) shirts?', 'tops', 'Shirt'],
  ['polos?|polo shirts?', 'tops', 'Polo'],
  ['blouses?', 'tops', 'Blouse'],
  ['tank tops?|tanks?|camisoles?|camis?|singlets?|sleeveless tops?', 'tops', 'Tank top'],
  ['tops?', 'tops', null],
  [`crew ?necks?${KNIT}|sweaters?|jumpers?|pullovers?|v ?neck (?:sweaters?|jumpers?)`, 'knitwear', 'Crewneck'],
  [`(?:chunky|cable) knits?${KNIT}|aran jumpers?`, 'knitwear', 'Chunky knit'],
  [`(?:half|quarter|1/4|1/2) zips?${KNIT}`, 'knitwear', 'Half zip'],
  [`(?:roll|turtle|polo|mock) ?necks?${KNIT}`, 'knitwear', 'Roll neck'],
  ['cardigans?', 'knitwear', 'Cardigan'],
  ['hoodies?|hooded sweatshirts?|zip hoodies?', 'knitwear', 'Hoodie'],
  ['sweatshirts?', 'knitwear', 'Sweatshirt'],
  ['knitwear', 'knitwear', null],
  ['jeans?', 'bottoms', 'Jeans'],
  ['chinos?|khakis', 'bottoms', 'Chinos'],
  ['(?:tailored|suit|dress|pleated|wool) (?:trousers?|pants?)|slacks', 'bottoms', 'Tailored trousers'],
  ['trousers?|pants?|cargos?|culottes?', 'bottoms', 'Casual trousers'],
  ['joggers?|sweatpants?|track ?(?:pants?|suit bottoms?)|leggings?', 'bottoms', 'Joggers'],
  ['shorts', 'bottoms', 'Shorts'],
  ['skirts?|mini ?skirts?', 'bottoms', 'Skirt'],
  ['bottoms', 'bottoms', null],
  ['dress|dresses|sundress(?:es)?|(?:shirt|slip|mini|midi|maxi) dress(?:es)?', 'dresses', 'Casual dress'],
  ['gowns?|(?:evening|cocktail|ball|formal) (?:dress(?:es)?|gowns?)', 'dresses', 'Evening dress'],
  ['jumpsuits?|playsuits?|rompers?|boiler ?suits?', 'dresses', 'Jumpsuit'],
  ['dungarees?|overalls?', 'dresses', 'Dungarees'],
  ['sneakers?|trainers?|(?:running|tennis|basketball|gym|training|skate) shoes?|runners?|plimsolls?', 'shoes', 'Sneakers'],
  ['boots?|booties?', 'shoes', 'Boots'],
  ['loafers?|moccasins?|driving shoes?|boat shoes?', 'shoes', 'Loafers'],
  ['dress shoes?|oxfords|oxford shoes?|derby|derbys|derbies|derby shoes?|brogues?|monk straps?(?: shoes?)?', 'shoes', 'Dress shoes'],
  ['heels?|high heels?|pumps?|stilettos?', 'shoes', 'Heels'],
  ['flats|ballet (?:flats?|pumps?|shoes?)|ballerinas?|mules?|mary janes?', 'shoes', 'Flats'],
  ['sandals?|slides?|flip flops?|espadrilles?', 'shoes', 'Sandals'],
  ['shoes?|footwear', 'shoes', null],
  ['belts?', 'accessories', 'Belt'],
  ['caps?|(?:baseball|bucket|sun) (?:caps?|hats?)|hats?', 'accessories', 'Cap'],
  ['beanies?|(?:knit|knitted|wool) hats?', 'accessories', 'Beanie'],
  ['scarf|scarves|bandanas?|shawls?', 'accessories', 'Scarf'],
  ['gloves?|mittens?', 'accessories', 'Gloves'],
  ['bags?|totes?|backpacks?|rucksacks?|handbags?|clutch|clutches|(?:tote|shoulder|crossbody|belt|messenger) bags?', 'accessories', 'Bag'],
  ['sunglasses', 'accessories', 'Sunglasses'],
  ['ties?|neckties?|bow ties?', 'accessories', 'Tie'],
  ['watch|watches', 'accessories', 'Watch'],
  ['necklaces?|bracelets?|rings?|earrings?|pendants?|brooch(?:es)?|cufflinks|jewell?ery', 'accessories', 'Jewellery'],
  ['accessories', 'accessories', null],
];
const PATTERNS = RULES.map(([words, category, type]) => ({ find: new RegExp(`(?<![\\w/])(?:${words})(?!\\w)`, 'g'), category, type }));

interface Hit extends Kind { start: number; end: number }
const hitsIn = (text: string): Hit[] =>
  PATTERNS.flatMap(({ find, category, type }) => [...text.matchAll(find)].map((m) => ({ category, type, start: m.index, end: m.index + m[0].length })));

/** In a name the garment comes last ("denim shirt", "shirt dress"), before any "with ..." or colour. */
const headNoun = (hits: readonly Hit[]): Hit | undefined => [...hits].sort((a, b) => b.end - a.end || a.start - b.start)[0];
/** In a sentence the garment comes first; later ones are what to wear it with. */
const firstNoun = (hits: readonly Hit[]): Hit | undefined => [...hits].sort((a, b) => a.start - b.start || b.end - a.end)[0];

function readName(text: string): Hit | undefined {
  const [head = ''] = text.split(/\s(?:with|in|for|by|from)\s|[,(|]/);
  return headNoun(hitsIn(head)) ?? headNoun(hitsIn(text));
}

/** Works out the kind of piece from its name, then the shop's section, then its description. */
export function classify([name, section, description]: readonly (string | null | undefined)[]): Kind | null {
  const tidy = (text?: string | null) => plain(text ?? '').replace(/[-–_]+/g, ' ').replace(/['’]s\b/g, '');
  const found = [readName(tidy(name)), headNoun(hitsIn(tidy(section))), firstNoun(hitsIn(tidy(description)))].filter((h) => h !== undefined);
  const [best] = found;
  if (!best) return null;
  // "Shoes" in the name can be narrowed by a more exact word elsewhere, but only within shoes.
  const type = best.type ?? found.find((h) => h.category === best.category && h.type)?.type ?? null;
  return { category: best.category, type };
}
