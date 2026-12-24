import { publicUrl, readLink } from '../../shared/productLink.js';
import type { Suggested } from './suggest';
import type { Item, Price } from './types';

/** The add and edit form. Shop details are kept as typed until saving. */
export interface Draft extends Pick<Item, 'name' | 'category' | 'type' | 'color' | 'fabric' | 'warmth' | 'formality' | 'patterned' | 'notes'> {
  brand: string;
  shade: string;
  amount: string;
  currency: string;
  link: string;
}

export const BLANK: Draft = {
  name: '', category: 'tops', type: 'T-shirt', color: 'white', fabric: '', warmth: 1, formality: 2, patterned: false, notes: '',
  brand: '', shade: '', amount: '', currency: '', link: '',
};

export const draftOf = (item: Item): Draft => ({
  name: item.name, category: item.category, type: item.type, color: item.color, fabric: item.fabric, warmth: item.warmth, formality: item.formality, patterned: item.patterned, notes: item.notes,
  brand: item.brand ?? '', shade: item.shade ?? '', amount: item.price ? String(item.price.amount) : '', currency: item.price?.currency ?? '', link: item.link ?? '',
});

export type ShopDetails = Pick<Item, 'brand' | 'shade' | 'price' | 'link'>;
export interface CheckedDetails { details: ShopDetails; problems: { price?: string; link?: string } }

function readPrice(amount: string, currency: string): Price | string {
  const typed = amount.replace(/\s/g, '').replace(/,(?=\d{3}(?:\D|$))/g, '');
  if (!/^\d{1,9}(?:[.,]\d{1,3})?$/.test(typed)) return 'Write the price as a number, such as 120 or 89.50.';
  const code = currency.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? { amount: Number(typed.replace(',', '.')), currency: code } : 'Add a three-letter currency, such as USD.';
}

/** Checks the optional shop details. Blank ones are left out, so older pieces stay as they were. */
export function readDetails({ brand, shade, amount, currency, link }: Pick<Draft, 'brand' | 'shade' | 'amount' | 'currency' | 'link'>): CheckedDetails {
  const price = amount.trim() ? readPrice(amount, currency) : undefined;
  const checked = link.trim() ? readLink(link) : undefined;
  return {
    details: {
      ...(brand.trim() && { brand: brand.trim() }),
      ...(shade.trim() && { shade: shade.trim() }),
      ...(typeof price === 'object' && { price }),
      ...(checked && 'url' in checked && { link: checked.url }),
    },
    problems: {
      ...(typeof price === 'string' && { price }),
      ...(checked && 'problem' in checked && { link: 'That does not look like a shop link. Fix it or clear it.' }),
    },
  };
}

type Field = keyof Draft;
/** Fields that only make sense together: if the wearer set one, the import leaves them all alone. */
const TOGETHER: readonly (readonly Field[])[] = [['name'], ['brand'], ['category', 'type'], ['color', 'shade'], ['fabric'], ['patterned'], ['amount', 'currency']];

/** Fills in an import, keeping what the wearer typed and clearing what an earlier import left behind. */
export function applySuggestion(draft: Draft, fields: Suggested, touched: ReadonlySet<Field>): Draft {
  const imported: Draft = { ...BLANK, ...fields };
  const kept = TOGETHER.filter((group) => group.some((f) => touched.has(f))).flat();
  // Estimates belong to the kind of piece, so they are dropped along with it.
  const levels = (['warmth', 'formality'] as const).filter((f) => touched.has(f) || kept.includes('type'));
  const keep: Field[] = ['notes', ...kept, ...levels];
  return { ...imported, ...Object.fromEntries(keep.map((f) => [f, draft[f]])) };
}

/** "$850" or "€12.50", as the wearer's own language writes it. */
export function formatPrice({ amount, currency }: Price): string {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, trailingZeroDisplay: 'stripIfInteger' }).format(amount);
  } catch {
    return `${amount} ${currency}`;
  }
}

/** Checked again whenever it is shown, so only a public https page can ever be opened. */
export const safeLink = (link: string | undefined): string | null => (link ? publicUrl(link)?.href ?? null : null);
