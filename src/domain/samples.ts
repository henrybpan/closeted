import type { ColorId } from './color';
import type { CategoryId, Item, Level } from './types';

type Row = [slug: string, name: string, category: CategoryId, type: string, color: ColorId, fabric: string,
  warmth: Level, formality: Level, notes: string, patterned?: boolean];

const ROWS: readonly Row[] = [
  ['work-jacket', 'Teal work jacket', 'outerwear', 'Jacket', 'teal', 'Cotton canvas', 3, 2, 'Mustard corduroy collar. Four patch pockets.'],
  ['corduroy-trucker', 'Caramel corduroy trucker', 'outerwear', 'Jacket', 'caramel', 'Corduroy', 3, 3, 'Fits over a shirt, snug over a heavy knit.'],
  ['leather-bomber', 'Black leather bomber', 'outerwear', 'Leather jacket', 'black', 'Leather', 4, 3, 'Keep it out of the rain.'],
  ['trench-coat', 'Sand trench coat', 'outerwear', 'Trench coat', 'sand', 'Cotton gabardine', 3, 4, 'Double-breasted, belted. Sheds rain.'],
  ['denim-jacket', 'Denim jacket', 'outerwear', 'Denim jacket', 'denim', 'Denim', 2, 2, 'Mid wash.'],
  ['white-tee', 'White crew tee', 'tops', 'T-shirt', 'white', 'Cotton jersey', 1, 2, 'Heavyweight, boxy cut.'],
  ['washed-black-tee', 'Washed black tee', 'tops', 'T-shirt', 'black', 'Cotton jersey', 1, 1, 'Oversized. Faded on purpose.'],
  ['breton-top', 'Navy striped Breton', 'tops', 'Long-sleeve tee', 'ivory', 'Cotton jersey', 2, 2, 'Navy stripes on ivory.', true],
  ['oxford-shirt', 'Pale blue oxford', 'tops', 'Shirt', 'lightblue', 'Oxford cotton', 2, 4, 'Button-down collar.'],
  ['navy-polo', 'Navy polo', 'tops', 'Polo', 'navy', 'Cotton piqué', 1, 3, ''],
  ['grey-hoodie', 'Grey hoodie', 'knitwear', 'Hoodie', 'grey', 'Loopback cotton', 3, 1, ''],
  ['cable-knit', 'Ivory cable knit', 'knitwear', 'Chunky knit', 'ivory', 'Wool', 5, 3, 'Wash cold, dry flat.'],
  ['burgundy-crewneck', 'Burgundy crewneck', 'knitwear', 'Crewneck', 'burgundy', 'Lambswool', 3, 3, ''],
  ['olive-cardigan', 'Olive cardigan', 'knitwear', 'Cardigan', 'olive', 'Wool', 3, 3, 'Two front pockets.'],
  ['navy-half-zip', 'Navy half zip', 'knitwear', 'Half zip', 'navy', 'Merino wool', 3, 3, ''],
  ['blue-jeans', 'Blue jeans', 'bottoms', 'Jeans', 'denim', 'Denim', 2, 2, 'Straight leg.'],
  ['black-jeans', 'Black jeans', 'bottoms', 'Jeans', 'black', 'Denim', 2, 2, 'Straight leg.'],
  ['khaki-chinos', 'Khaki chinos', 'bottoms', 'Chinos', 'sand', 'Cotton twill', 2, 3, ''],
  ['charcoal-trousers', 'Charcoal trousers', 'bottoms', 'Tailored trousers', 'charcoal', 'Wool', 2, 4, 'Double pleat, full length.'],
  ['olive-shorts', 'Olive shorts', 'bottoms', 'Shorts', 'olive', 'Cotton twill', 1, 1, 'Fatigue pockets.'],
  ['white-sneakers', 'White sneakers', 'shoes', 'Sneakers', 'white', 'Leather', 2, 2, 'Suede toe, gum sole.'],
  ['chelsea-boots', 'Black Chelsea boots', 'shoes', 'Boots', 'black', 'Leather', 3, 4, ''],
  ['suede-loafers', 'Brown suede loafers', 'shoes', 'Loafers', 'brown', 'Suede', 2, 4, 'No rain.'],
  ['navy-cap', 'Navy cap', 'accessories', 'Cap', 'navy', 'Cotton twill', 1, 1, ''],
  ['leather-belt', 'Brown leather belt', 'accessories', 'Belt', 'brown', 'Leather', 1, 4, 'Silver buckle.'],
];

/** The sample closet. Ids are stable so removed samples can be put back. */
export const SAMPLE_ITEMS: readonly Item[] = ROWS.map(
  ([slug, name, category, type, color, fabric, warmth, formality, notes, patterned = false], index) => ({
    id: `sample-${slug}`,
    name, category, type, color, fabric, warmth, formality, notes, patterned,
    source: 'sample',
    image: { kind: 'url', url: `/samples/${slug}.webp` },
    createdAt: index,
    updatedAt: index,
  }),
);
