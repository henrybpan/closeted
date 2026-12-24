/** @typedef {{ limit: number, windowMs: number, maxKeys?: number, now?: () => number }} RateLimitOptions */

/**
 * Counts uses per key in this server's memory. Returns 0 when allowed, or the seconds to wait.
 * @param {RateLimitOptions} options
 */
export function createRateLimit({ limit, windowMs, maxKeys = 5000, now = Date.now }) {
  /** @type {Map<string, { start: number, uses: number }>} */
  const seen = new Map();
  return (/** @type {string} */ key) => {
    const time = now();
    const known = seen.get(key);
    const current = known && time - known.start < windowMs ? known : { start: time, uses: 0 };
    if (current.uses >= limit) return Math.ceil((current.start + windowMs - time) / 1000);
    // Re-adding keeps the map in order of last use, so the first key is always the stalest.
    seen.delete(key);
    seen.set(key, { ...current, uses: current.uses + 1 });
    const [stalest] = seen.keys();
    if (seen.size > maxKeys && stalest !== undefined) seen.delete(stalest);
    return 0;
  };
}

/**
 * Runs at most `atOnce` jobs together. Returns null instead of queueing when full.
 * @param {number} atOnce
 */
export function createGate(atOnce) {
  let running = 0;
  /** @template T @param {() => Promise<T>} job @returns {Promise<T> | null} */
  return (job) => {
    if (running >= atOnce) return null;
    running += 1;
    return job().finally(() => { running -= 1; });
  };
}
