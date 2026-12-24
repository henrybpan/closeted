import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { localApi } from './server/localApi.js';

interface VercelConfig {
  headers: { source: string; headers: { key: string; value: string }[] }[];
}

// `vite preview` serves the same headers as Vercel, so end-to-end tests run under the real CSP.
const vercel = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8')) as VercelConfig;
const siteHeaders = Object.fromEntries(
  (vercel.headers.find((entry) => entry.source === '/(.*)')?.headers ?? []).map(({ key, value }) => [key, value]),
);

/** The deployed function, or the same handler with an invented shop in place of the network for end-to-end tests. */
const loadApi = async () => {
  if (process.env.PEGRAIL_TEST_SHOP !== '1') return (await import('./api/import.js')).default;
  const [{ createImportHandler }, { fetchFromShop }] = await Promise.all([import('./server/importHandler.js'), import('./server/testing/fixtureShop.js')]);
  const plenty = { limit: 1000, windowMs: 60_000 };
  return createImportHandler({ fetchPublic: fetchFromShop, limits: { visitor: plenty, shop: plenty, everyone: plenty } });
};

export default defineConfig({
  plugins: [react(), localApi(loadApi)],
  // Fonts and images stay as files; the CSP does not allow data: fonts.
  build: { assetsInlineLimit: 0 },
  preview: { headers: siteHeaders },
  test: {
    // The page runs in a browser stand-in; the importer runs in plain Node, as it does when deployed.
    projects: [
      { extends: true, test: { name: 'app', environment: 'jsdom', setupFiles: ['./src/test/setup.ts'], include: ['src/**/*.test.{ts,tsx}'] } },
      { extends: true, test: { name: 'server', environment: 'node', include: ['{server,shared}/**/*.test.ts'] } },
    ],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}', '{api,server,shared}/**/*.js'],
      exclude: ['src/test/**', 'server/testing/**', 'src/main.tsx', '**/*.test.{ts,tsx}'],
      thresholds: { statements: 80, branches: 80, functions: 80, lines: 80 },
    },
  },
});
