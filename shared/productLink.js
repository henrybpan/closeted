/**
 * Rules for the links Pegrail will import from. The page and the importer share this file, so a link is cleaned
 * before it leaves the browser and checked again when it arrives.
 */

const MAX_LENGTH = 2048;
const MAX_VALUE_LENGTH = 100;

/** @typedef {'empty' | 'not-a-link' | 'too-long' | 'not-public'} LinkProblem */

// Names that only ever resolve inside a network, or never.
const PRIVATE_ENDINGS = new Set(['localhost', 'localdomain', 'local', 'internal', 'intranet', 'private', 'corp', 'home', 'lan', 'arpa', 'test', 'invalid', 'example', 'onion', 'alt']);

/** @param {string} host */
function isPublicHost(host) {
  const labels = host.split('.');
  const ending = labels.at(-1) ?? '';
  // new URL() has already turned every spelling of an IPv4 address into digits, so a numeric ending is always an address.
  return host.length <= 253 && labels.length > 1 && labels.every(Boolean) && !host.startsWith('[') && !/^\d+$/.test(ending) && !PRIVATE_ENDINGS.has(ending);
}

/**
 * An https address on the public web, or null. Plain http is upgraded; logins and unusual ports are refused.
 * @param {string} text
 * @param {string} [base]
 * @returns {URL | null}
 */
export function publicUrl(text, base) {
  if (text.length > MAX_LENGTH) return null;
  try {
    const given = new URL(text, base);
    if (given.protocol !== 'https:' && given.protocol !== 'http:') return null;
    if (given.username || given.password || given.port || !isPublicHost(given.hostname)) return null;
    return new URL(given.href.replace(/^http:/, 'https:'));
  } catch {
    return null;
  }
}

const TRACKING_PREFIX = /^(utm|hsa|mtm|pk|piwik|matomo|oly|vero|gad|aff|af|ir|itm|cm|mkt|mc|rdt)_|^_|^(irclick|irgwc|ran(mid|eaid|siteid)|cjevent|cjdata|affiliate|campaign)/;
const TRACKING = new Set([
  'gclid', 'gclsrc', 'dclid', 'gbraid', 'wbraid', 'fbclid', 'msclkid', 'ttclid', 'twclid', 'yclid', 'sccid', 'igsh', 'igshid', 'epik', 'li_fat_id', 'srsltid', 'clickid', 'click_id',
  'awc', 'sscid', 's_kwcid', 'ef_id', 'ref', 'referrer', 'referer', 'source', 'adid', 'ad_id', 'adgroupid', 'spm', 'scm', 'trk', 'tag', 'share', 'shared', 'si',
]);
const PERSONAL = /token|session|sessid|passw|secret|signature|api_?key|jwt|e_?mail|(^|_)(auth|sid|sig|pwd|otp|key|user|userid|uid|customer|account|order|cart|phone)(_|$)/;

/** @param {string} pair */
function isNeeded(pair) {
  const [rawName = '', ...rest] = pair.split('=');
  try {
    const name = decodeURIComponent(rawName).replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase();
    const value = decodeURIComponent(rest.join('='));
    return name !== '' && !TRACKING.has(name) && !TRACKING_PREFIX.test(name) && !PERSONAL.test(name)
      && value.length <= MAX_VALUE_LENGTH && !value.includes('@') && !value.startsWith('eyJ');
  } catch {
    return false;
  }
}

/**
 * The same address without its fragment, tracking codes, session ids or anything that looks personal.
 * @param {URL} url
 */
export function withoutTracking(url) {
  const query = url.search.slice(1).split('&').filter(isNeeded).join('&');
  const path = url.pathname.replace(/;jsessionid=[^/;]*/gi, '');
  return `${url.origin}${path}${query ? `?${query}` : ''}`;
}

/**
 * Reads a pasted link, including one inside a shared message.
 * @param {string} text
 * @returns {{ url: string } | { problem: LinkProblem }}
 */
export function readLink(text) {
  const pasted = text.trim();
  if (!pasted) return { problem: 'empty' };
  const inMessage = /\s/.test(pasted);
  const found = /https?:\/\/[^\s<>"']+/i.exec(pasted)?.[0];
  const bare = !inMessage && /^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$/i.test(pasted) ? `https://${pasted}` : undefined;
  const link = (inMessage ? found?.replace(/[.,;:!)\]]+$/, '') : /^https?:\/\//i.test(pasted) ? pasted : bare);
  if (!link) return { problem: 'not-a-link' };
  if (link.length > MAX_LENGTH) return { problem: 'too-long' };
  const url = publicUrl(link);
  return url ? { url: withoutTracking(url) } : { problem: 'not-public' };
}

/**
 * The shop's address as people say it: "example.com".
 * @param {string} link
 */
export const siteOf = (link) => publicUrl(link)?.hostname.replace(/^www\./, '') ?? '';
