import { afterEach, describe, expect, it, vi } from 'vitest';
import { importProduct } from './importProduct';

const LINK = 'https://shop.example.com/p';
const product = { sourceUrl: LINK, name: 'Boot', brand: null, category: null, color: null, material: null, description: null, price: { amount: 5, currency: 'USD' }, image: { data: btoa('photo'), mime: 'image/jpeg', width: 3, height: 3 } };
const answer = (body: unknown, status = 200) => vi.stubGlobal('fetch', vi.fn(async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })));
const ok = (data: unknown) => answer({ success: true, data, error: null });
const run = () => importProduct(LINK, new AbortController().signal);
const problem = () => run().then(() => 'ok', (e: Error) => e.message);
afterEach(() => vi.unstubAllGlobals());

describe('asking for a product', () => {
  it('identifies dated saved product data separately from live results', async () => {
    ok({ ...product, capturedOn: '2026-12-22' });
    expect((await run()).capturedOn).toBe('2026-12-22');
    ok(product);
    expect((await run()).capturedOn).toBeUndefined();
  });
  it('sends only the link, and turns the photo into a file', async () => {
    ok(product);
    const { facts, photo } = await run();
    expect(facts).toMatchObject({ name: 'Boot', price: { amount: 5, currency: 'USD' } });
    expect([photo?.type, await photo?.text()]).toEqual(['image/jpeg', 'photo']);
    const [url, init] = vi.mocked(fetch).mock.calls[0]!;
    expect(url).toBe('/api/import');
    expect(init).toMatchObject({ method: 'POST', body: JSON.stringify({ url: LINK }), credentials: 'omit' });
  });
  it.each([['blocked', /does not let/], ['not_found', /no longer/], ['no_product', /find a product/], ['timeout', /too long/], ['rate_limited', /few minutes|a minute/], ['something_new', /did not work/]])('explains %s', async (code, message) => {
    answer({ success: false, data: null, error: { code, message: 'server text' } }, 422);
    expect(await problem()).toMatch(message);
  });
  it('copes with replies that are not ours', async () => {
    for (const body of ['<html>504</html>', '', 'null', '[]']) { answer(body, 504); expect(await problem()).toMatch(/did not work/); }
    for (const bad of [null, {}, { ...product, sourceUrl: 'javascript:alert(1)' }, { ...product, name: 5 }, { ...product, price: { amount: 'x', currency: 'USD' } }, { ...product, price: { amount: 5, currency: '<b>' } }]) { ok(bad); expect(await problem()).toMatch(/did not work/); }
  });
  it('drops a photo it cannot trust but keeps the rest', async () => {
    for (const image of [null, { data: '!!', mime: 'image/jpeg' }, { data: btoa('x'), mime: 'image/svg+xml' }, { data: 'a'.repeat(5_000_000), mime: 'image/jpeg' }, 'x']) { ok({ ...product, image }); expect((await run()).photo).toBeNull(); }
  });
  it('tells being offline from being cancelled', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    expect(await problem()).toMatch(/connection/);
    const stop = new AbortController();
    vi.stubGlobal('fetch', vi.fn(async (_u: string, init: RequestInit) => { stop.abort(); throw init.signal!.reason; }));
    await expect(importProduct(LINK, stop.signal)).rejects.toMatchObject({ name: 'AbortError' });
  });
});
