import { publicUrl } from '../../shared/productLink.js';
import type { ProductFacts } from '../domain/suggest';

const ENDPOINT = '/api/import';
const TIMEOUT_MS = 30_000;
const MAX_PHOTO_CHARS = 4_000_000;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const MANUAL = 'Your link is kept below. Save a photo from the shop, add it here, and fill in the rest yourself.';
const MESSAGES: Record<string, string> = {
  blocked: `That shop does not let other sites read its pages. ${MANUAL}`,
  not_found: 'That page is no longer there. Check the link, or add the piece yourself.',
  no_product: `We could not find a product on that page. Paste the page for a single item, or carry on by hand. ${MANUAL}`,
  unsupported: `That link is not a shop page. ${MANUAL}`,
  too_big: `That page is too large to read. ${MANUAL}`,
  unreachable: `That page could not be reached. Check the link. ${MANUAL}`,
  timeout: `That shop took too long to answer. You can try again. ${MANUAL}`,
  link: 'That link cannot be used. Paste the public web address of a product.',
  rate_limited: 'That is a lot of imports at once. Wait a minute, then try again.',
  busy: 'The importer is busy. Try again in a moment.',
};
const FAILED = `The import did not work. ${MANUAL}`;
const OFFLINE = 'The importer could not be reached. Check your connection and try again.';

export class ImportProblem extends Error {}

export interface Imported { facts: ProductFacts; photo: File | null; capturedOn?: string }

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string | null => value === null || (typeof value === 'string' && value.length <= 2000);
const isPrice = (value: unknown): value is ProductFacts['price'] =>
  value === null || (isRecord(value) && typeof value.amount === 'number' && Number.isFinite(value.amount) && value.amount >= 0
    && (value.currency === null || (typeof value.currency === 'string' && /^[A-Z]{3}$/.test(value.currency))));

function readFacts(data: unknown): ProductFacts | null {
  if (!isRecord(data)) return null;
  const { sourceUrl, name, brand, category, color, material, description, price } = data;
  if (typeof sourceUrl !== 'string' || !publicUrl(sourceUrl) || !isPrice(price)) return null;
  if (!isText(name) || !isText(brand) || !isText(category) || !isText(color) || !isText(material) || !isText(description)) return null;
  return { sourceUrl, name, brand, category, color, material, description, price };
}

/** A file like one the wearer picked, so it goes through the same checks and clean-up. */
function readPhoto(image: unknown): File | null {
  if (!isRecord(image) || typeof image.data !== 'string' || typeof image.mime !== 'string') return null;
  if (!PHOTO_TYPES.includes(image.mime) || image.data.length > MAX_PHOTO_CHARS) return null;
  try {
    const bytes = Uint8Array.from(atob(image.data), (c) => c.charCodeAt(0));
    return new File([bytes], 'product-photo', { type: image.mime });
  } catch {
    return null;
  }
}

async function request(url: string, signal: AbortSignal): Promise<Response> {
  try {
    // No `mode: 'same-origin'`: with this site's no-referrer policy, browsers would then send "Origin: null" and be refused.
    return await fetch(ENDPOINT, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url }), credentials: 'omit', cache: 'no-store',
      signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new ImportProblem(error instanceof DOMException && error.name === 'TimeoutError' ? MESSAGES.timeout : OFFLINE);
  }
}

/** Asks Pegrail's importer to read a product page. The link is the only thing sent. */
export async function importProduct(url: string, signal: AbortSignal): Promise<Imported> {
  const response = await request(url, signal);
  const body: unknown = await response.json().catch(() => null);
  if (signal.aborted) throw signal.reason;
  const reply = isRecord(body) ? body : {};
  if (reply.success !== true) {
    const code = isRecord(reply.error) && typeof reply.error.code === 'string' ? reply.error.code : '';
    throw new ImportProblem(Object.hasOwn(MESSAGES, code) ? MESSAGES[code] : FAILED);
  }
  const facts = readFacts(reply.data);
  if (!facts || !isRecord(reply.data)) throw new ImportProblem(FAILED);
  const date = reply.data.capturedOn;
  const capturedOn = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined;
  return { facts, photo: readPhoto(reply.data.image), capturedOn };
}
