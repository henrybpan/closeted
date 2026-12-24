import { publicUrl, siteOf } from '../shared/productLink.js';
import { ImportError } from './importError.js';
import { isNode, isProduct, listOf, readJsonLd, typesOf } from './jsonLd.js';
import { plainText, readTags } from './pageTags.js';
import { priceOfOffers, readPrice } from './price.js';

/** @typedef {import('./jsonLd.js').Node} Node */
/** @typedef {import('./pageTags.js').PageTags} PageTags */
/**
 * What the page itself says. Anything it does not say is null; nothing is guessed here.
 * @typedef {object} ProductFacts
 * @property {string | null} name
 * @property {string | null} brand
 * @property {string | null} category
 * @property {string | null} color
 * @property {string | null} material
 * @property {string | null} description
 * @property {import('./price.js').Price | null} price
 */
/** @typedef {ProductFacts & { images: string[] }} PageProduct */

const LIMIT = { name: 200, short: 120, material: 400, description: 800 };
const MAX_IMAGES = 6;
const MAX_VARIANTS = 500;
const MAX_FAMILY = 12;
const MAX_LISTED = 60;
const BOT_CHECK = /^(just a moment|access (to this page has been )?denied|attention required|pardon our interruption|robot or human|are you (a )?(human|robot)|human verification|security (check|checkpoint)|captcha|bot verification|request (blocked|unsuccessful)|403 forbidden|verify(ing)? (that )?you are (a )?human|client challenge|one moment)/i;

/**
 * @param {Buffer} body
 * @param {string} contentType
 */
export function decodePage(body, contentType) {
  const declared = /charset=["']?([\w-]+)/i.exec(contentType)?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(body.subarray(0, 4096).toString('latin1'))?.[1] ?? 'utf-8';
  try {
    return new TextDecoder(declared).decode(body);
  } catch {
    return new TextDecoder().decode(body);
  }
}

/**
 * The first readable text in a value, which may be plain, a list, or an object with a name.
 * @param {unknown} value
 * @param {number} limit
 * @returns {string | null}
 */
function textOf(value, limit) {
  for (const part of listOf(value).slice(0, MAX_LISTED)) {
    const raw = isNode(part) ? part.name ?? part['@value'] ?? part.value : part;
    const text = typeof raw === 'string' || typeof raw === 'number' ? plainText(String(raw), limit) : '';
    if (text) return text;
  }
  return null;
}

/** @template T @param {readonly T[]} from @param {(item: T) => string | null} read */
const firstText = (from, read) => from.reduce((/** @type {string | null} */ found, item) => found ?? read(item), null);
const same = (/** @type {string | null} */ a, /** @type {string | null} */ b) => a !== null && b !== null && a.toLowerCase() === b.toLowerCase();

/** @param {Node} node @param {string} page */
function addressOf(node, page) {
  const offer = listOf(node.offers).slice(0, MAX_LISTED).find((o) => isNode(o) && typeof o.url === 'string');
  const given = node.url ?? (isNode(offer) ? offer.url : undefined);
  return typeof given === 'string' ? publicUrl(given, page) : null;
}

/**
 * The variant the link points at, judged by its address or its query, such as "?variant=2".
 * @param {readonly Node[]} variants
 * @param {Node} group
 * @param {string} page
 */
function chosenVariant(variants, group, page) {
  const here = new URL(page);
  const wanted = [...here.searchParams];
  const groupPath = addressOf(group, page)?.pathname;
  const ranked = variants.map((variant) => {
    const url = addressOf(variant, page);
    if (!url || url.pathname !== here.pathname) return { variant, score: 0 };
    const matches = wanted.filter(([name, value]) => url.searchParams.get(name) === value).length;
    return { variant, score: matches || (groupPath && groupPath !== url.pathname ? 1 : 0) };
  });
  const best = ranked.reduce((/** @type {typeof ranked[number] | null} */ top, r) => (r.score > (top?.score ?? 0) ? r : top), null);
  return best?.variant ?? null;
}

/**
 * The product's records, most relevant first, and the one to name it after.
 * @param {readonly Node[]} nodes
 * @param {string} page
 * @param {string | null} heading
 */
function relevantRecords(nodes, page, heading) {
  const here = new URL(page).pathname;
  const products = nodes.filter(isProduct);
  const score = (/** @type {Node} */ node) => {
    const address = addressOf(node, page);
    const name = textOf(node, LIMIT.name);
    return (address ? (address.pathname === here ? 4 : -4) : 0) + (name && heading?.toLowerCase().includes(name.toLowerCase()) ? 2 : 0) + (node.offers || node.hasVariant ? 1 : 0);
  };
  const [main] = products.map((node) => ({ node, score: score(node) })).sort((a, b) => b.score - a.score).map((r) => r.node);
  if (!main) return { named: [], records: [] };
  // A page often describes one product twice, each time with different details.
  const family = [main, ...products.filter((p) => p !== main && same(textOf(p, LIMIT.name), textOf(main, LIMIT.name)))].slice(0, MAX_FAMILY);
  /** @type {Node[]} */
  const variants = [];
  let remaining = MAX_VARIANTS;
  for (const record of family) {
    const batch = listOf(record.hasVariant).slice(0, remaining);
    variants.push(...batch.filter(isNode));
    remaining -= batch.length;
    if (!remaining) break;
  }
  const chosen = chosenVariant(variants, family.find((p) => p.hasVariant) ?? main, page);
  const [first] = variants;
  return { named: [...family, ...(chosen ?? first ? [/** @type {Node} */ (chosen ?? first)] : [])], records: chosen ? [chosen, ...family] : first ? [...family, first] : family };
}

/**
 * A detail kept in the product's list of extra properties, such as { name: "Fabric", value: "Wool" }.
 * @param {Node} node
 * @param {RegExp} name
 */
const extraProperty = (node, name) => firstText(listOf(node.additionalProperty).slice(0, MAX_LISTED), (p) => (isNode(p) && typeof p.name === 'string' && name.test(p.name) ? textOf(p.value, LIMIT.material) : null));

/**
 * Shops shorten their own name in product data ("EA"). It is spelled out only if the shop's full name fits the initials.
 * @param {string | null} brand
 * @param {readonly (string | null)[]} fullNames
 */
function spellOut(brand, fullNames) {
  if (!brand || !/^\p{Lu}{2,5}$/u.test(brand)) return brand;
  const initials = (/** @type {string} */ name) => name.split(/[\s-]+/).map((w) => w[0]?.toUpperCase() ?? '').join('');
  return fullNames.find((name) => name && initials(name) === brand) ?? brand;
}

/**
 * Drops the shop's name from a page heading: "Wool scarf | Knit Co" is "Wool scarf".
 * @param {string | null} heading
 * @param {readonly (string | null)[]} shopNames
 * @param {string} page
 */
function withoutShop(heading, shopNames, page) {
  if (!heading) return null;
  const site = siteOf(page).split('.')[0] ?? '';
  // "KNITCO US" at the end of a heading on knitco.com is the shop too, even if the page never names itself.
  const isSite = (/** @type {string} */ part) => site.length > 2 && part.split(' ').length <= 3 && part.toLowerCase().replace(/[^a-z0-9]/g, '').startsWith(site.replace(/-/g, ''));
  const parts = heading.split(/\s+[|–—·•-]\s+/);
  const kept = parts.filter((part, i) => !shopNames.some((shop) => same(shop, part)) && !(i > 0 && i === parts.length - 1 && isSite(part)));
  return kept.length && kept.length < parts.length ? kept.join(' - ') : heading;
}

/** @param {readonly unknown[]} values @param {string} page */
function imageAddresses(values, page) {
  const found = values.flatMap((v) => listOf(v).slice(0, MAX_LISTED)).map((v) => (isNode(v) ? v.url ?? v.contentUrl ?? v['@id'] : v)).filter((v) => typeof v === 'string');
  return [...new Set(found.map((v) => publicUrl(String(v).trim(), page)?.href).filter((v) => v !== undefined))];
}

/** @param {readonly Node[]} nodes */
function breadcrumbs(nodes) {
  const trail = nodes.find((n) => typesOf(n).includes('breadcrumblist') && listOf(n.itemListElement).length > 0);
  const names = listOf(trail?.itemListElement).slice(0, MAX_LISTED).map((step) => (isNode(step) ? textOf(step.name, 60) ?? textOf(step.item, 60) : null)).filter((n) => n !== null);
  return names.length ? names.join(' > ').slice(0, LIMIT.short) : null;
}

/** @param {PageTags} tags */
const isMarkedAsProduct = ({ metas, hasProductMarkup }) =>
  hasProductMarkup || /product/i.test(metas.get('og:type') ?? '') || [...metas.keys()].some((key) => /^(product|og):price/.test(key));

/**
 * Reads what a page says about its product from JSON-LD, then microdata, then Open Graph and plain meta tags.
 * @param {string} html
 * @param {string} page
 * @returns {PageProduct}
 */
export function readProduct(html, page) {
  const tags = readTags(html);
  const { nodes, follow } = readJsonLd(tags.data);
  const meta = (/** @type {string[]} */ ...keys) => firstText(keys, (key) => textOf(tags.metas.get(key), LIMIT.description));
  const prop = (/** @type {string} */ key) => (tags.hasProductMarkup ? textOf(tags.props.get(key), LIMIT.description) : null);
  const heading = meta('og:title', 'twitter:title');
  const { named, records } = relevantRecords(nodes, page, heading);
  const field = (/** @type {string} */ key, /** @type {number} */ limit) =>
    firstText(records, (r) => textOf(listOf(r[key]).slice(0, MAX_LISTED).map(follow), limit));

  const title = textOf(tags.title, LIMIT.name);
  const isCertain = records.length > 0 || isMarkedAsProduct(tags);
  if (!isCertain && BOT_CHECK.test(title ?? '')) throw new ImportError('blocked');
  const metaImages = ['og:image:secure_url', 'og:image', 'twitter:image', 'image_src'].map((key) => tags.metas.get(key));
  // Without product data, a titled picture on an inner page is worth offering; a home page or article is not.
  const isLikely = isCertain || (heading !== null && metaImages.some(Boolean) && new URL(page).pathname !== '/' && !/article|profile/i.test(tags.metas.get('og:type') ?? ''));
  if (!isLikely) return { name: null, brand: null, category: null, color: null, material: null, description: null, price: null, images: [] };

  const siteName = meta('og:site_name', 'application-name');
  const recordImages = records.map((r) => imageAddresses([r.image], page)).find((list) => list.length > 0) ?? [];
  return {
    name: firstText(named, (r) => textOf(r.name, LIMIT.name)) ?? prop('name') ?? withoutShop(heading ?? (isCertain ? title : null), [siteName, meta('product:brand', 'og:brand')], page),
    brand: spellOut(field('brand', LIMIT.short) ?? field('manufacturer', LIMIT.short) ?? prop('brand') ?? meta('product:brand', 'og:brand'), [siteName, field('seller', LIMIT.short), firstText(records, (r) => firstText(listOf(r.offers).slice(0, MAX_LISTED), (o) => (isNode(o) ? textOf(o.seller, LIMIT.short) : null)))]),
    category: field('category', LIMIT.short) ?? meta('product:category', 'og:product:category') ?? breadcrumbs(nodes),
    color: field('color', LIMIT.short) ?? firstText(records, (r) => extraProperty(r, /^colou?r( name)?$/i)) ?? prop('color') ?? meta('product:color', 'og:color'),
    material: field('material', LIMIT.material) ?? firstText(records, (r) => extraProperty(r, /material|fabric|composition/i)) ?? prop('material') ?? meta('product:material', 'og:material'),
    description: field('description', LIMIT.description) ?? meta('og:description', 'description', 'twitter:description'),
    price: records.reduce((/** @type {ReturnType<typeof priceOfOffers>} */ found, r) => found ?? priceOfOffers(r.offers), null)
      ?? (tags.hasProductMarkup ? readPrice(tags.props.get('price'), tags.props.get('pricecurrency')) : null)
      ?? readPrice(tags.metas.get('product:price:amount') ?? tags.metas.get('og:price:amount'), tags.metas.get('product:price:currency') ?? tags.metas.get('og:price:currency')),
    images: [...new Set([...recordImages, ...(tags.hasProductMarkup ? imageAddresses([tags.props.get('image')], page) : []), ...imageAddresses(metaImages, page)])].slice(0, MAX_IMAGES),
  };
}
