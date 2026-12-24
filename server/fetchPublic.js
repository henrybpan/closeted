import dns from 'node:dns';
import { Agent, fetch as undiciFetch } from 'undici';
import { publicUrl } from '../shared/productLink.js';
import { isPublicAddress } from './address.js';
import { ImportError } from './importError.js';

const MAX_REDIRECTS = 5;
const CONNECT_TIMEOUT_MS = 5000;
const REDIRECTS = new Set([301, 302, 303, 307, 308]);
const REFUSALS = new Set([401, 403, 407, 429, 451, 503]);
const GONE = new Set([404, 410]);
const TIMEOUTS = new Set(['UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT', 'ETIMEDOUT']);

/** @typedef {(host: string, options: dns.LookupAllOptions, done: (error: NodeJS.ErrnoException | null, addresses: dns.LookupAddress[]) => void) => void} Resolve */

/**
 * The lookup the connection itself uses. It checks every answer and passes on those same addresses, so there is no
 * second lookup that could give a different (private) answer after the check.
 * @param {Resolve} resolve
 */
export function createSafeLookup(resolve = dns.lookup) {
  /**
   * @param {string} host
   * @param {dns.LookupOptions} options
   * @param {(error: NodeJS.ErrnoException | null, address: any, family?: number) => void} done
   */
  return (host, options, done) => {
    resolve(host, { family: options.family, hints: options.hints, all: true }, (error, addresses) => {
      if (error) return done(error, '');
      const [first] = addresses;
      if (!first || !addresses.every(({ address }) => isPublicAddress(address))) return done(new Error('Not a public address'), '');
      return options.all ? done(null, addresses) : done(null, first.address, first.family);
    });
  };
}

/**
 * @typedef {object} FetchOptions
 * @property {string} accept
 * @property {readonly string[]} types Content types worth reading. A trailing slash matches a whole family.
 * @property {number} maxBytes Counted after decompression.
 * @property {boolean} [truncate] Keep the first part of something too long, instead of refusing it.
 * @property {AbortSignal} signal
 */
/** @typedef {{ url: string, contentType: string, body: Buffer }} Fetched */
/** @typedef {(url: string, options: FetchOptions) => Promise<Fetched>} FetchPublic */
/** @typedef {import('undici').Response} UpstreamResponse */

/** @param {UpstreamResponse} response */
const discard = (response) => response.body?.cancel().catch(() => undefined);

/**
 * @param {UpstreamResponse} response
 * @param {FetchOptions} options
 */
async function readBody(response, { maxBytes, truncate = false }) {
  if (!truncate && Number(response.headers.get('content-length')) > maxBytes) throw new ImportError('too_big');
  if (!response.body) return Buffer.alloc(0);
  /** @type {Uint8Array[]} */
  const chunks = [];
  let size = 0;
  // Leaving the loop early cancels the download.
  for await (const chunk of response.body) {
    chunks.push(chunk);
    size += chunk.byteLength;
    if (size > maxBytes && !truncate) throw new ImportError('too_big');
    if (size >= maxBytes) break;
  }
  return Buffer.concat(chunks, Math.min(size, maxBytes));
}

/**
 * @param {UpstreamResponse} response
 * @param {FetchOptions} options
 */
function checkResponse(response, { types }) {
  if (REFUSALS.has(response.status)) throw new ImportError('blocked');
  if (GONE.has(response.status)) throw new ImportError('not_found');
  if (!response.ok) throw new ImportError('unreachable');
  const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
  const kind = contentType.split(';')[0]?.trim() ?? '';
  if (!types.some((type) => (type.endsWith('/') ? kind.startsWith(type) : kind === type))) throw new ImportError('unsupported');
  return contentType;
}

/**
 * @param {unknown} error
 * @param {AbortSignal} signal
 */
function explain(error, signal) {
  if (error instanceof ImportError) return error;
  const { code, cause } = /** @type {{ code?: string, cause?: { code?: string } }} */ (error ?? {});
  return new ImportError(signal.aborted || TIMEOUTS.has(cause?.code ?? code ?? '') ? 'timeout' : 'unreachable');
}

/**
 * Reads one public web address. Every hop is https on the standard port, to a checked public address.
 * @param {{ resolve?: Resolve, fetch?: typeof undiciFetch }} [parts]
 * @returns {FetchPublic}
 */
export function createFetchPublic({ resolve, fetch = undiciFetch } = {}) {
  const dispatcher = new Agent({
    connect: { lookup: createSafeLookup(resolve), timeout: CONNECT_TIMEOUT_MS },
    allowH2: false,
    // Some shops send very long cookie and policy headers.
    maxHeaderSize: 64 * 1024,
    keepAliveTimeout: 1000,
  });

  return async (start, options) => {
    let address = start;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const url = publicUrl(address);
      if (!url) throw new ImportError('unreachable');
      try {
        const response = await fetch(url.href, {
          dispatcher, redirect: 'manual', credentials: 'omit', referrerPolicy: 'no-referrer', signal: options.signal,
          headers: { accept: options.accept, 'accept-language': 'en-US,en;q=0.9' },
        });
        const location = REDIRECTS.has(response.status) ? response.headers.get('location') : null;
        if (location) {
          discard(response);
          address = new URL(location, url).href;
          continue;
        }
        try {
          const contentType = checkResponse(response, options);
          return { url: url.href, contentType, body: await readBody(response, options) };
        } catch (error) {
          discard(response);
          throw error;
        }
      } catch (error) {
        throw explain(error, options.signal);
      }
    }
    throw new ImportError('unreachable');
  };
}
