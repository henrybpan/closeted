import { isNode, listOf } from './jsonLd.js';

/** @typedef {{ amount: number, currency: string | null }} Price */

const MAX_AMOUNT = 10_000_000;
const MAX_OFFERS = 100;
/** Only signs that mean one currency. "$" is used by many. */
const SIGNS = /** @type {const} */ ([['€', 'EUR'], ['£', 'GBP'], ['US$', 'USD'], ['₩', 'KRW'], ['₹', 'INR']]);
const THREE_DECIMALS = new Set(['BHD', 'IQD', 'JOD', 'KWD', 'LYD', 'OMR', 'TND']);

/** @param {string} text @param {string | null} currency */
function parseAmount(text, currency) {
  const digits = /^\s*-/.test(text) ? '' : (/\d[\d.,'’\s]*/.exec(text)?.[0] ?? '').replace(/['’\s]/g, '').replace(/[.,]+$/, '');
  const last = Math.max(digits.lastIndexOf('.'), digits.lastIndexOf(','));
  if (last < 0) return Number(digits || NaN);
  const [mark, after] = [digits[last] ?? '', digits.length - last - 1];
  const other = mark === '.' ? ',' : '.';
  // "1,299" and "1.299" are thousands; "12.99", "12,99" and "1.299,00" have decimals.
  const isThousands = digits.split(mark).length > 2 || (after === 3 && !digits.includes(other) && !THREE_DECIMALS.has(currency ?? ''));
  const whole = digits.slice(0, last).replace(/[.,]/g, '');
  return Number(isThousands ? whole + digits.slice(last + 1) : `${whole}.${digits.slice(last + 1)}`);
}

/**
 * @param {unknown} amount
 * @param {unknown} currency
 * @returns {Price | null}
 */
export function readPrice(amount, currency) {
  if (typeof amount !== 'number' && typeof amount !== 'string') return null;
  const code = typeof currency === 'string' && /^[a-z]{3}$/i.test(currency.trim()) ? currency.trim().toUpperCase() : null;
  const known = code ?? SIGNS.find(([sign]) => String(amount).includes(sign))?.[1] ?? null;
  const value = typeof amount === 'number' ? amount : parseAmount(amount, known);
  return Number.isFinite(value) && value > 0 && value <= MAX_AMOUNT ? { amount: Math.round(value * 1000) / 1000, currency: known } : null;
}

/** @param {unknown} spec */
const isListPrice = (spec) => isNode(spec) && typeof spec.priceType === 'string' && /ListPrice|Strikethrough|SRP/i.test(spec.priceType);

/**
 * The first usable price in a product's offers, preferring what is charged now over the list price.
 * @param {unknown} offers
 * @returns {Price | null}
 */
export function priceOfOffers(offers) {
  let waiting = listOf(offers).slice(0, MAX_OFFERS);
  for (let depth = 0; depth < 3 && waiting.length; depth++) {
    /** @type {unknown[]} */
    const nested = [];
    for (const offer of waiting) {
      if (!isNode(offer)) continue;
      const price = readPrice(offer.price ?? offer.lowPrice, offer.priceCurrency);
      if (price) return price;
      for (const spec of listOf(offer.priceSpecification).slice(0, MAX_OFFERS - nested.length)) {
        if (!isListPrice(spec)) nested.push(spec);
      }
      nested.push(...listOf(offer.offers).slice(0, MAX_OFFERS - nested.length));
    }
    waiting = nested;
  }
  return null;
}
