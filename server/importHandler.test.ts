import { afterEach, describe, expect, it, vi } from 'vitest';
import api from '../api/import.js';
import { fetchFromShop, SHOP, SNEAKERS } from './testing/fixtureShop.js';
import { createImportHandler } from './importHandler.js';
import { ImportError } from './importError.js';

const HOST = 'pegrail.example.com';
const send = (handler: { fetch(r: Request): Promise<Response> }, { body = JSON.stringify({ url: SNEAKERS }), headers = {}, method = 'POST' }: { body?: BodyInit | null; headers?: Record<string, string | null>; method?: string } = {}) => {
  const all = { host: HOST, origin: `https://${HOST}`, 'content-type': 'application/json', 'x-real-ip': '9.9.9.9', ...headers };
  return handler.fetch(new Request(`https://${HOST}/api/import`, {
    method, headers: Object.fromEntries(Object.entries(all).filter((e): e is [string, string] => e[1] !== null)), body: method === 'GET' ? null : body, duplex: 'half',
  } as RequestInit));
};
const make = (fetchPublic = fetchFromShop, limits = {}) => createImportHandler({ fetchPublic, limits });
const ask = async (url: unknown, handler = make()) => (await send(handler, { body: JSON.stringify({ url }) })).json();

afterEach(() => vi.restoreAllMocks());

describe('import requests', () => {
  it('uses a dated public snapshot only for a matching blocked product and prefers a fresh result', async () => {
    const { data } = await ask(SNEAKERS);
    const snapshot = { ...data, name: 'Older listing', capturedOn: '2026-12-22' };
    const blocked = async () => { throw new ImportError('blocked'); };
    const handler = createImportHandler({ fetchPublic: blocked, catalog: [snapshot] });
    expect((await ask(SNEAKERS, handler)).data).toMatchObject(snapshot);
    expect((await ask(SNEAKERS + '?variant=2', handler)).error.code).toEqual('blocked');
    const live = createImportHandler({ fetchPublic: fetchFromShop, catalog: [snapshot] });
    expect((await ask(SNEAKERS, live)).data.name).toBe('Court sneakers');
  });
  it('returns the product and a real photo', async () => {
    const response = await send(make());
    expect(response.status).toBe(200);
    expect(Object.fromEntries(response.headers)).toMatchObject({ 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-type': 'application/json; charset=utf-8' });
    expect(response.headers.has('access-control-allow-origin')).toBe(false);
    const { success, data, error } = await response.json();
    expect([success, error]).toEqual([true, null]);
    expect(data).toMatchObject({ sourceUrl: SNEAKERS, name: 'Court sneakers', brand: 'Example Atelier', color: 'Blue Night', price: { amount: 420, currency: 'USD' }, image: { mime: 'image/jpeg', width: 800, height: 1000 } });
    expect(data).not.toHaveProperty('images');
    expect(Buffer.from(data.image.data, 'base64').subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]));
  });
  it('cleans the link again before using it', async () => {
    const asked = vi.fn(fetchFromShop);
    const { data } = await ask(`${SNEAKERS}?utm_source=mail&token=abc#x`, make(asked));
    expect(asked.mock.calls[0]![0]).toBe(SNEAKERS);
    expect(data.sourceUrl).toBe(SNEAKERS);
  });
  it.each([
    ['another site', { headers: { origin: 'https://evil.example.com' } }, 403, 'origin'], ['no origin', { headers: { origin: null } }, 403, 'origin'], ['a null origin', { headers: { origin: 'null' } }, 403, 'origin'],
    ['a cross-site fetch', { headers: { 'sec-fetch-site': 'cross-site' } }, 403, 'origin'], ['a sibling site', { headers: { 'sec-fetch-site': 'same-site' } }, 403, 'origin'],
    ['plain http', { headers: { origin: `http://${HOST}` } }, 403, 'origin'],
    ['a form post', { headers: { 'content-type': 'text/plain' } }, 415, 'content_type'], ['a disguised type', { headers: { 'content-type': 'text/plain; application/json' } }, 415, 'content_type'], ['no type', { headers: { 'content-type': '' } }, 415, 'content_type'],
    ['GET', { method: 'GET' }, 405, 'method'], ['PUT', { method: 'PUT' }, 405, 'method'],
    ['broken JSON', { body: '{' }, 400, 'request'], ['a list', { body: '[]' }, 400, 'request'], ['null', { body: 'null' }, 400, 'request'], ['no link', { body: '{}' }, 400, 'request'], ['a number', { body: '{"url":5}' }, 400, 'request'],
    ['extra settings', { body: JSON.stringify({ url: SNEAKERS, headers: { a: 1 } }) }, 400, 'request'], ['a huge body', { body: JSON.stringify({ url: 'x'.repeat(20_000) }) }, 400, 'request'],
    ['a private link', { body: JSON.stringify({ url: 'http://169.254.169.254/latest' }) }, 400, 'link'],
  ])('refuses %s', async (_name, request, status, code) => {
    const asked = vi.fn(fetchFromShop);
    const response = await send(make(asked), request);
    expect(response.status).toBe(status);
    expect(await response.json()).toMatchObject({ success: false, data: null, error: { code } });
    expect(asked).not.toHaveBeenCalled();
  });
  it('works on a local address over http', async () => {
    expect((await send(make(), { headers: { host: 'localhost:5173', origin: 'http://localhost:5173' } })).status).toBe(200);
  });
  it('slows down one visitor, and one shop, without stopping the rest', async () => {
    const handler = make(fetchFromShop, { visitor: { limit: 2, windowMs: 60_000 } });
    const from = (ip: string) => send(handler, { headers: { 'x-real-ip': ip } });
    expect([(await from('1.1.1.1')).status, (await from('1.1.1.1')).status]).toEqual([200, 200]);
    const refused = await from('1.1.1.1');
    expect(refused.status).toBe(429);
    expect(Number(refused.headers.get('retry-after'))).toBeGreaterThan(0);
    expect((await from('2.2.2.2')).status).toBe(200);
    expect([(await from('2606:4700:1:2::1')).status, (await from('2606:4700:1:2::2')).status, (await from('2606:4700:1:2:ffff::3')).status]).toEqual([200, 200, 429]);
    const oneShop = make(fetchFromShop, { shop: { limit: 1, windowMs: 60_000 } });
    expect([(await send(oneShop, { headers: { 'x-real-ip': '1.1.1.1' } })).status, (await send(oneShop, { headers: { 'x-real-ip': '2.2.2.2' } })).status]).toEqual([200, 429]);
  });
  it('turns away extra work when busy', async () => {
    let release = () => {};
    const slow = make(async (...args) => { await new Promise<void>((r) => { release = r; }); return fetchFromShop(...args); }, { atOnce: 1 });
    const first = send(slow);
    await vi.waitFor(async () => expect((await send(slow)).status).toBe(503));
    release();
    await vi.waitFor(async () => { release(); expect((await Promise.race([first, new Promise<Response>((_, no) => setTimeout(no, 20))])).status).toBe(200); });
  });
  it.each([['/closed-door', 'blocked', 422], ['/nowhere', 'not_found', 422], ['/about', 'no_product', 422]])('explains %s', async (path, code, status) => {
    const response = await send(make(), { body: JSON.stringify({ url: SHOP + path }) });
    expect([response.status, (await response.json()).error.code]).toEqual([status, code]);
  });
  it('recognises a bot check served as an ordinary page', async () => {
    const wall = make(async (url) => ({ url, contentType: 'text/html', body: Buffer.from('<title>Just a moment...</title><meta property="og:title" content="Just a moment...">') }));
    expect((await ask(SNEAKERS, wall)).error.code).toBe('blocked');
  });
  it('still returns the details when no photo can be used', async () => {
    expect((await ask(`${SHOP}/plain-scarf`)).data).toMatchObject({ name: 'Long scarf', price: null, image: null });
  });
  it('tries the next photo when the first fails', async () => {
    const asked: string[] = [];
    const flaky = make(async (url, options) => { asked.push(url); if (url.includes('front')) throw new ImportError('blocked'); return fetchFromShop(url, options); });
    expect((await ask(SNEAKERS, flaky)).data.image).not.toBeNull();
    expect(asked.at(-1)).toContain('side');
  });
  it('hides unexpected failures, and never writes links to the log', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const response = await send(make(async (url) => { throw new Error(`boom ${url}`); }));
    expect(response.status).toBe(500);
    expect(JSON.stringify(await response.json())).not.toMatch(/boom|atelier/);
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/atelier|court/);
  });
  it('is what the deployed function serves', async () => {
    expect((await send(api, { method: 'GET' })).status).toBe(405);
    expect((await (await send(api, { body: JSON.stringify({ url: 'http://10.0.0.1/' }) })).json()).error.code).toBe('link');
  });
});
