import { gzipSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { createFetchPublic, createSafeLookup } from './fetchPublic.js';

type Addr = { address: string; family: number };
const PUBLIC: Addr = { address: '93.184.216.34', family: 4 };
const resolver = (...answers: Addr[][]) => {
  let n = 0;
  return vi.fn((_h: string, _o: object, cb: (e: Error | null, a: Addr[]) => void) => cb(null, answers[Math.min(n++, answers.length - 1)]!));
};
const look = (lookup: ReturnType<typeof createSafeLookup>, options: object = { all: true }) =>
  new Promise((resolve, reject) => lookup('shop.example.com', options, (e: Error | null, ...rest: unknown[]) => (e ? reject(e) : resolve(rest))));

const page = { accept: 'text/html', maxBytes: 1000, types: ['text/html'], signal: AbortSignal.timeout(2000) };
const stub = (...responses: (Response | Error)[]) => {
  const calls: { url: string; init: RequestInit & { dispatcher?: unknown } }[] = [];
  const fetch = vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), init });
    const next = responses.shift();
    if (!next || next instanceof Error) throw next ?? new Error('no more responses');
    return next;
  });
  return { get: createFetchPublic({ fetch: fetch as never }), calls };
};
const html = (body: BodyInit = '<p>hi', init: ResponseInit = {}) => new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8' }, ...init });
const go = (location: string, status = 302) => new Response(null, { status, headers: { location } });
const code = (promise: Promise<unknown>) => promise.then(() => 'ok', (e: { code?: string }) => e.code);

describe('safe lookup', () => {
  it('hands the connection exactly the addresses it checked', async () => {
    expect(await look(createSafeLookup(resolver([PUBLIC]) as never))).toEqual([[PUBLIC]]);
    expect(await look(createSafeLookup(resolver([PUBLIC]) as never), {})).toEqual([PUBLIC.address, 4]);
  });
  it('refuses a name if any answer is private, including on a later connection', async () => {
    await expect(look(createSafeLookup(resolver([PUBLIC, { address: '10.0.0.1', family: 4 }]) as never))).rejects.toThrow();
    const rebinding = createSafeLookup(resolver([PUBLIC], [{ address: '127.0.0.1', family: 4 }]) as never);
    await look(rebinding);
    await expect(look(rebinding)).rejects.toThrow();
    await expect(look(createSafeLookup(resolver([{ address: '::ffff:127.0.0.1', family: 6 }]) as never))).rejects.toThrow();
    await expect(look(createSafeLookup(resolver([]) as never))).rejects.toThrow();
  });
  it('guards the real network client, not just the helper', async () => {
    const resolve = resolver([{ address: '127.0.0.1', family: 4 }]);
    expect(await code(createFetchPublic({ resolve: resolve as never })('https://shop.example.com/', page))).toBe('unreachable');
    expect(resolve).toHaveBeenCalledOnce();
  });
});

describe('fetching public pages', () => {
  it('sends no cookies or referrer and never follows redirects by itself', async () => {
    const { get, calls } = stub(html('<p>hello'));
    const result = await get('https://shop.example.com/p', page);
    expect(result.body.toString()).toBe('<p>hello');
    expect(calls[0]!.init).toMatchObject({ redirect: 'manual', credentials: 'omit', referrerPolicy: 'no-referrer' });
    expect(calls[0]!.init.dispatcher).toBeDefined();
    expect(Object.keys(calls[0]!.init.headers as object).sort()).toEqual(['accept', 'accept-language']);
  });
  it('follows public redirects and reports where it ended up', async () => {
    const { get, calls } = stub(go('/new', 301), go('http://www.example.com/final', 308), html());
    expect((await get('https://shop.example.com/old', page)).url).toBe('https://www.example.com/final');
    expect(calls.map((c) => c.url)).toEqual(['https://shop.example.com/old', 'https://shop.example.com/new', 'https://www.example.com/final']);
  });
  it.each(['http://169.254.169.254/latest/meta-data', 'http://localhost/', 'https://a:b@shop.example.com/', 'https://shop.example.com:9200/', 'file:///etc/passwd', 'javascript:1', 'http://[::1]/', 'http://2130706433/'])('refuses a redirect to %s', async (to) => {
    const { get, calls } = stub(go(to), html());
    expect(await code(get('https://shop.example.com/', page))).toBe('unreachable');
    expect(calls).toHaveLength(1);
  });
  it('gives up on redirect loops and redirects to nowhere', async () => {
    const loop = stub(...Array.from({ length: 10 }, () => go('/again')));
    expect(await code(loop.get('https://shop.example.com/', page))).toBe('unreachable');
    expect(loop.calls.length).toBeLessThanOrEqual(6);
    expect(await code(stub(new Response(null, { status: 302 })).get('https://shop.example.com/', page))).toBe('unreachable');
  });
  it('checks the first address too', async () => {
    const { get, calls } = stub(html());
    expect(await code(get('http://127.0.0.1/', page))).toBe('unreachable');
    expect(calls).toHaveLength(0);
  });
  it.each([[403, 'blocked'], [429, 'blocked'], [401, 'blocked'], [503, 'blocked'], [404, 'not_found'], [410, 'not_found'], [500, 'unreachable'], [418, 'unreachable']])('explains a %i', async (status, expected) => {
    expect(await code(stub(html('no', { status })).get('https://shop.example.com/', page))).toBe(expected);
  });
  it('only reads the kind of file it asked for', async () => {
    for (const type of ['application/pdf', 'application/json', 'image/svg+xml', '']) {
      expect(await code(stub(new Response('x', { headers: { 'content-type': type } })).get('https://shop.example.com/', page))).toBe('unsupported');
    }
  });
  it('stops at the size limit', async () => {
    const big = 'a'.repeat(5000);
    expect((await stub(html(big)).get('https://shop.example.com/', { ...page, truncate: true })).body).toHaveLength(1000);
    expect(await code(stub(html(big)).get('https://shop.example.com/', page))).toBe('too_big');
    expect(await code(stub(html('small', { headers: { 'content-type': 'text/html', 'content-length': '99999' } })).get('https://shop.example.com/', page))).toBe('too_big');
    const endless = new ReadableStream({ pull(c) { c.enqueue(new Uint8Array(400)); } });
    expect((await stub(html(endless)).get('https://shop.example.com/', { ...page, truncate: true })).body).toHaveLength(1000);
  });
  it('reports slow sites and failed connections without leaking details', async () => {
    const never = createFetchPublic({ fetch: ((_u: string, { signal }: RequestInit) => new Promise((_r, reject) => { signal!.addEventListener('abort', () => reject(signal!.reason)); })) as never });
    expect(await code(never('https://shop.example.com/', { ...page, signal: AbortSignal.timeout(10) }))).toBe('timeout');
    expect(await code(stub(Object.assign(new TypeError('fetch failed'), { cause: { code: 'UND_ERR_CONNECT_TIMEOUT' } })).get('https://shop.example.com/', page))).toBe('timeout');
    const failure = await stub(new Error('getaddrinfo ENOTFOUND secret.example.com')).get('https://shop.example.com/', page).catch((e: Error) => e);
    expect(String(failure)).not.toContain('secret');
  });
  it('is not fooled by compressed bodies', async () => {
    // fetch unpacks before we count, so the limit applies to the unpacked size.
    const bomb = new Response(new Blob([gzipSync(Buffer.alloc(1_000_000))]).stream().pipeThrough(new DecompressionStream('gzip')), { headers: { 'content-type': 'text/html' } });
    expect(await code(stub(bomb).get('https://shop.example.com/', page))).toBe('too_big');
  });
});
