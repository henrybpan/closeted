import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { localApi, toMiddleware } from './localApi.js';

let server: Server | undefined;
afterEach(() => { server?.closeAllConnections(); server?.close(); });
const serve = async (handler: (request: Request) => Promise<Response>, next: (e?: unknown) => void = () => {}) => {
  const middleware = toMiddleware({ fetch: handler });
  server = createServer((req, res) => { void middleware(req as never, res, (e?: unknown) => { next(e); res.statusCode = 500; res.end(); }); });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', r));
  return `http://127.0.0.1:${(server!.address() as AddressInfo).port}/`;
};

describe('the local stand-in for Vercel', () => {
  it('passes requests and replies through, and sets the visitor address itself', async () => {
    const url = await serve(async (r) => Response.json({ method: r.method, ip: r.headers.get('x-real-ip'), body: await r.text() }, { status: 201, headers: { 'x-mark': 'yes' } }));
    const reply = await fetch(url, { method: 'POST', body: 'hello', headers: { 'x-real-ip': '6.6.6.6' } });
    expect([reply.status, reply.headers.get('x-mark')]).toEqual([201, 'yes']);
    expect(await reply.json()).toEqual({ method: 'POST', ip: '127.0.0.1', body: 'hello' });
    expect((await (await fetch(url)).json()).method).toBe('GET');
  });
  it('tells the handler when the visitor leaves, and hands failures on', async () => {
    let signal: AbortSignal | undefined;
    const url = await serve((r) => { signal = r.signal; return new Promise(() => {}); });
    const leave = new AbortController();
    const going = fetch(url, { signal: leave.signal }).catch(() => 'left');
    await vi.waitFor(() => expect(signal).toBeDefined());
    leave.abort();
    expect(await going).toBe('left');
    await vi.waitFor(() => expect(signal!.aborted).toBe(true));
    server!.close();
    const next = vi.fn();
    expect((await fetch(await serve(async () => { throw new Error('x'); }, next))).status).toBe(500);
    expect(next).toHaveBeenCalledOnce();
  });
  it('is mounted in both development and preview', async () => {
    const use = vi.fn();
    const plugin = localApi(async () => ({ fetch: async () => new Response() })) as unknown as Record<string, (s: object) => Promise<void>>;
    await plugin.configureServer!({ middlewares: { use } });
    await plugin.configurePreviewServer!({ middlewares: { use } });
    expect(use.mock.calls.map(([path]) => path)).toEqual(['/api/import', '/api/import']);
  });
});
