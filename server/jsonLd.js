/** @typedef {Record<string, unknown>} Node A JSON-LD object. Its values can be anything the page put there. */

const MAX_NODES = 3000;
const MAX_DEPTH = 8;
const MAX_TYPES = 60;
/** Where a page's main item may sit. Related products and lists are left out on purpose. */
const HOLDERS = ['@graph', 'mainEntity', 'mainEntityOfPage', 'about'];
const PRODUCT_TYPES = new Set(['product', 'productgroup', 'individualproduct', 'productmodel', 'someproducts']);

/** @param {unknown} value @returns {value is Node} */
export const isNode = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
/** @param {unknown} value @returns {unknown[]} */
export const listOf = (value) => (Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]);

/** @param {Node} node */
export const typesOf = (node) => listOf(node['@type']).slice(0, MAX_TYPES).filter((t) => typeof t === 'string')
  .map((t) => String(t).slice(0, 160).replace(/^(https?:\/\/schema\.org\/|schema:)/i, '').toLowerCase());
/** @param {Node} node */
export const isProduct = (node) => typesOf(node).some((type) => PRODUCT_TYPES.has(type));

/** @param {string} block @returns {unknown} */
function parse(block) {
  const json = block.replace(/^\s*(?:<!--|\/\*\s*<!\[CDATA\[\s*\*\/|\/\/\s*<!\[CDATA\[|<!\[CDATA\[)/, '').replace(/(?:-->|\/\*\s*\]\]>\s*\*\/|\/\/\s*\]\]>|\]\]>)\s*$/, '');
  // Line breaks inside strings are common in shop data, and are not valid JSON.
  for (const text of [json, json.replace(/\p{Cc}+/gu, ' ').replace(/,\s*([}\]])/g, '$1')]) {
    try {
      return JSON.parse(text);
    } catch { /* try the tidied version, then give up on this block */ }
  }
  return null;
}

/**
 * Every top-level object in the page's data, and a way to follow "@id" references between them.
 * @param {readonly string[]} blocks
 */
export function readJsonLd(blocks) {
  /** @type {Node[]} */
  const nodes = [];
  /** @type {{ value: unknown, depth: number }[]} */
  let waiting = blocks.slice(0, MAX_NODES).map((block) => ({ value: parse(block), depth: 0 }));
  while (waiting.length && nodes.length < MAX_NODES) {
    /** @type {typeof waiting} */
    const next = [];
    for (const { value, depth } of waiting) {
      if (nodes.length >= MAX_NODES) break;
      if (isNode(value)) nodes.push(value);
      if (depth >= MAX_DEPTH || next.length >= MAX_NODES) continue;
      const children = Array.isArray(value) ? value
        : isNode(value) ? HOLDERS.filter((key) => Object.hasOwn(value, key)).map((key) => value[key]) : [];
      for (const child of children) {
        if (next.length >= MAX_NODES) break;
        next.push({ value: child, depth: depth + 1 });
      }
    }
    waiting = next;
  }
  const byId = new Map(nodes.filter((n) => typeof n['@id'] === 'string' && Object.keys(n).length > 1).map((n) => [n['@id'], n]));
  /** @param {unknown} value */
  const follow = (value) => (isNode(value) && Object.keys(value).length === 1 ? byId.get(value['@id']) ?? value : value);
  return { nodes, follow };
}
