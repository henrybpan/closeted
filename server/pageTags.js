import { Parser } from 'htmlparser2';

const MAX_DATA_BLOCKS = 60;
/** Room for markup around the words we keep. Without a cap, one huge text could be parsed over and over. */
const RAW_ALLOWANCE = 10;

/**
 * Visible text without markup, entities, or characters that hide or reorder it.
 * @param {string} text
 * @param {number} limit
 */
export function plainText(text, limit) {
  const raw = text.slice(0, limit * RAW_ALLOWANCE);
  const parts = /[<&]/.test(raw) ? stripMarkup(raw) : raw;
  const tidy = parts.replace(/\p{Cc}/gu, ' ').replace(/\p{Cf}/gu, '').replace(/\s+/g, ' ').trim();
  return tidy.length > limit ? [...tidy.slice(0, limit)].slice(0, -1).join('').trim() : tidy;
}

/** @param {string} html */
function stripMarkup(html) {
  let text = '';
  let hidden = 0;
  const isHidden = (/** @type {string} */ name) => name === 'script' || name === 'style';
  const parser = new Parser({
    onopentag: (name) => { hidden += isHidden(name) ? 1 : 0; text += ' '; },
    onclosetag: (name) => { hidden -= isHidden(name) ? 1 : 0; text += ' '; },
    ontext: (part) => { if (!hidden) text += part; },
  });
  parser.end(html);
  return text;
}

/**
 * @typedef {object} PageTags
 * @property {string} title
 * @property {ReadonlyMap<string, string>} metas First value of each meta tag, by lower-case property or name.
 * @property {ReadonlyMap<string, string>} props First value of each microdata property that carries one.
 * @property {boolean} hasProductMarkup Whether the page marks up a product with microdata.
 * @property {readonly string[]} data Raw JSON-LD blocks.
 */

/**
 * Collects the parts of a page that describe it. Nothing on the page is run or fetched.
 * @param {string} html
 * @returns {PageTags}
 */
export function readTags(html) {
  /** @type {Map<string, string>} */
  const metas = new Map();
  /** @type {Map<string, string>} */
  const props = new Map();
  /** @type {string[]} */
  const data = [];
  let [title, titleDone, inTitle, inData, hasProductMarkup] = ['', false, false, false, false];
  const keep = (/** @type {Map<string, string>} */ map, /** @type {string | undefined} */ key, /** @type {string | undefined} */ value) => {
    const name = key?.trim().toLowerCase();
    if (name && value?.trim() && !map.has(name)) map.set(name, value);
  };

  const parser = new Parser({
    onopentag(name, a) {
      if (name === 'title' && !titleDone) inTitle = true;
      if (name === 'script' && /^application\/ld\+json/i.test(a.type?.trim() ?? '') && data.length < MAX_DATA_BLOCKS) {
        inData = true;
        data.push('');
      }
      if (name === 'meta') keep(metas, a.property ?? a.name, a.content);
      if (name === 'link' && a.rel?.toLowerCase() === 'image_src') keep(metas, 'image_src', a.href);
      if (/schema\.org\/Product\b/i.test(a.itemtype ?? '')) hasProductMarkup = true;
      if (a.itemprop) keep(props, a.itemprop, a.content ?? a.src ?? a.href);
    },
    ontext(text) {
      if (inTitle) title += text;
      if (inData) data.push((data.pop() ?? '') + text);
    },
    onclosetag(name) {
      if (name === 'title' && inTitle) [inTitle, titleDone] = [false, true];
      if (name === 'script') inData = false;
    },
  });
  parser.end(html);
  return { title, metas, props, data, hasProductMarkup };
}
