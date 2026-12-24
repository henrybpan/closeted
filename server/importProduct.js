import { withoutTracking } from '../shared/productLink.js';
import { ImportError } from './importError.js';
import { preparePhoto } from './preparePhoto.js';
import { decodePage, readProduct } from './readProduct.js';

const PAGE_TIMEOUT_MS = 12_000;
// With the redraw limit in preparePhoto.js, the worst case stays under the function's 30 seconds.
const PHOTOS_TIMEOUT_MS = 8000;
const MAX_PAGE_BYTES = 4 * 1024 * 1024;
const MAX_PHOTO_BYTES = 12 * 1024 * 1024;
const PHOTO_ATTEMPTS = 3;

/** @typedef {import('./fetchPublic.js').FetchPublic} FetchPublic */
/** @typedef {import('./readProduct.js').ProductFacts & { sourceUrl: string, image: import('./preparePhoto.js').PreparedPhoto | null }} ImportedProduct */

/**
 * The first photo that opens. A missing photo is not a failure: the wearer can add their own.
 * @param {readonly string[]} addresses
 * @param {FetchPublic} fetchPublic
 * @param {AbortSignal} signal
 */
async function findPhoto(addresses, fetchPublic, signal) {
  for (const address of addresses.slice(0, PHOTO_ATTEMPTS)) {
    if (signal.aborted) return null;
    try {
      const { body } = await fetchPublic(address, { accept: 'image/avif,image/webp,image/png,image/jpeg', types: ['image/', 'application/octet-stream', 'binary/octet-stream'], maxBytes: MAX_PHOTO_BYTES, signal });
      return await preparePhoto(body);
    } catch (error) {
      if (!(error instanceof ImportError)) throw error;
    }
  }
  return null;
}

/**
 * @param {string} url A link that has already been checked and cleaned.
 * @param {FetchPublic} fetchPublic
 * @param {AbortSignal} signal Aborts when the visitor leaves.
 * @returns {Promise<ImportedProduct>}
 */
export async function importProduct(url, fetchPublic, signal) {
  const within = (/** @type {number} */ ms) => AbortSignal.any([signal, AbortSignal.timeout(ms)]);
  const page = await fetchPublic(url, { accept: 'text/html,application/xhtml+xml', types: ['text/html', 'application/xhtml+xml'], maxBytes: MAX_PAGE_BYTES, truncate: true, signal: within(PAGE_TIMEOUT_MS) });
  const { images, ...facts } = readProduct(decodePage(page.body, page.contentType), page.url);
  if (!facts.name && !facts.price && images.length === 0) throw new ImportError('no_product');
  return { sourceUrl: withoutTracking(new URL(page.url)), ...facts, image: await findPhoto(images, fetchPublic, within(PHOTOS_TIMEOUT_MS)) };
}
