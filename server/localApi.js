import { Readable } from 'node:stream';

/** @typedef {{ fetch(request: Request): Promise<Response> }} Handler */
/** @typedef {import('vite').Connect.NextHandleFunction} Middleware */

/** @param {Handler} handler @returns {Middleware} */
export const toMiddleware = (handler) => async (req, res, next) => {
  try {
    const leaving = new AbortController();
    res.on('close', () => { if (!res.writableEnded) leaving.abort(); });
    const headers = new Headers(Object.entries(req.headers).flatMap(([name, value]) => (typeof value === 'string' ? [[name, value]] : [])));
    // On Vercel the platform sets this; here it comes from the connection.
    headers.set('x-real-ip', req.socket.remoteAddress ?? 'local');
    const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
    const init = { method: req.method, headers, signal: leaving.signal, ...(hasBody ? { body: Readable.toWeb(req), duplex: 'half' } : {}) };
    const response = await handler.fetch(new Request(`http://${req.headers.host}/api/import`, /** @type {RequestInit} */ (init)));
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    next(error);
  }
};

/**
 * Serves /api/import from `vite` and `vite preview`, where there is no Vercel to do it.
 * @param {() => Promise<Handler>} load
 * @returns {import('vite').Plugin}
 */
export const localApi = (load) => {
  const serve = async (/** @type {{ middlewares: import('vite').Connect.Server }} */ server) => { server.middlewares.use('/api/import', toMiddleware(await load())); };
  return { name: 'pegrail-local-api', configureServer: serve, configurePreviewServer: serve };
};
