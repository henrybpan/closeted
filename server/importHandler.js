import { readLink } from '../shared/productLink.js';
import { ImportError, PROBLEMS } from './importError.js';
import { importProduct } from './importProduct.js';
import { createGate, createRateLimit } from './limits.js';

const MAX_BODY_BYTES = 8 * 1024;
const MINUTE = 60_000;
const DEFAULT_LIMITS = {
  visitor: { limit: 12, windowMs: MINUTE },
  /** Keeps Pegrail from being used to pester one shop. */
  shop: { limit: 40, windowMs: MINUTE },
  everyone: { limit: 120, windowMs: MINUTE },
  atOnce: 6,
};

/** @typedef {typeof DEFAULT_LIMITS} Limits */
/** @typedef {import('./importError.js').ProblemCode} ProblemCode */

/** @param {number} status @param {object} body @param {Record<string, string>} [headers] */
const reply = (status, body, headers = {}) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers },
});
/** @param {ProblemCode} code @param {Record<string, string>} [headers] */
const refuse = (code, headers) => reply(PROBLEMS[code][0], { success: false, data: null, error: { code, message: PROBLEMS[code][1] } }, headers);

/** Browsers set Origin and Sec-Fetch-Site themselves, so another site's page cannot pass for ours. @param {Request} request */
function isSameOrigin({ headers, url }) {
  const host = headers.get('host') ?? new URL(url).host;
  const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  const site = headers.get('sec-fetch-site');
  const origin = headers.get('origin');
  return (site === null || site === 'same-origin') && (origin === `https://${host}` || (isLocal && origin === `http://${host}`));
}

/** One household usually holds a whole IPv6 /64, so it counts as one visitor. @param {Headers} headers */
function visitorOf(headers) {
  // Set by Vercel (and by the local server) from the connection; a visitor cannot choose it.
  const ip = headers.get('x-real-ip')?.trim() ?? 'unknown';
  if (!ip.includes(':')) return ip;
  const start = ip.split('::')[0]?.split(':') ?? [];
  return [...start, '0', '0', '0', '0'].slice(0, 4).join(':');
}

/** @param {Request} request @returns {Promise<string>} */
async function readRequestedUrl(request) {
  /** @type {Uint8Array[]} */
  const chunks = [];
  let size = 0;
  for await (const chunk of request.body ?? []) {
    chunks.push(chunk);
    size += chunk.byteLength;
    if (size > MAX_BODY_BYTES) throw new ImportError('request');
  }
  /** @type {unknown} */
  let body;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new ImportError('request');
  }
  const isValid = typeof body === 'object' && body !== null && Object.keys(body).join() === 'url' && 'url' in body && typeof body.url === 'string';
  if (!isValid) throw new ImportError('request');
  const link = readLink(/** @type {{ url: string }} */ (body).url);
  if (!('url' in link)) throw new ImportError('link');
  return link.url;
}

/**
 * The import endpoint: one public product link in, the product's details and a redrawn photo out.
 * @param {{ fetchPublic: import('./fetchPublic.js').FetchPublic, limits?: Partial<Limits>, catalog?: readonly { sourceUrl: string, capturedOn: string }[] }} parts
 */
export function createImportHandler({ fetchPublic, limits = {}, catalog = [] }) {
  const { visitor, shop, everyone, atOnce } = { ...DEFAULT_LIMITS, ...limits };
  const takeVisitor = createRateLimit(visitor);
  const takeShop = createRateLimit(shop);
  const takeAny = createRateLimit(everyone);
  const gate = createGate(atOnce);
  const slowDown = (/** @type {number} */ seconds) => refuse('rate_limited', { 'retry-after': String(seconds) });

  /** @param {Request} request @returns {Promise<Response>} */
  async function fetch(request) {
    if (request.method !== 'POST') return refuse('method', { allow: 'POST' });
    if (!isSameOrigin(request)) return refuse('origin');
    if (!/^application\/json(\s*;\s*charset=utf-8)?$/i.test(request.headers.get('content-type')?.trim() ?? '')) return refuse('content_type');
    const wait = takeVisitor(visitorOf(request.headers)) || takeAny('all');
    if (wait) return slowDown(wait);
    try {
      const url = await readRequestedUrl(request);
      const shopWait = takeShop(new URL(url).hostname);
      if (shopWait) return slowDown(shopWait);
      const job = gate(async () => {
        const saved = catalog.find((entry) => entry.sourceUrl === url);
        try {
          const live = await importProduct(url, fetchPublic, request.signal);
          return live.image || !saved ? live : saved;
        } catch (error) {
          if (saved && error instanceof ImportError && ['blocked', 'no_product', 'timeout', 'unreachable'].includes(error.code)) return saved;
          throw error;
        }
      });
      return job ? reply(200, { success: true, data: await job, error: null }) : refuse('busy', { 'retry-after': '5' });
    } catch (error) {
      if (error instanceof ImportError) return refuse(error.code);
      // The name only: messages can contain the link.
      console.error('Product import failed:', error instanceof Error ? error.name : typeof error);
      return refuse('internal');
    }
  }
  return { fetch };
}
