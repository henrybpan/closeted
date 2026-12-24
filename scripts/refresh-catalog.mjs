// Editorial input only. Never collect links submitted by visitors.
import { writeFile } from 'node:fs/promises';
import { createFetchPublic } from '../server/fetchPublic.js';
import { importProduct } from '../server/importProduct.js';
import { readLink } from '../shared/productLink.js';

const pages = process.argv.slice(2);
if (!pages.length) throw new Error('Supply the public product URLs for the catalog.');
const fetchPublic = createFetchPublic();
const products = [];
for (const page of pages) {
  const link = readLink(page);
  if (!link.url || link.url !== page || new URL(page).search) throw new Error('Expected a clean, public product address.');
  const product = await importProduct(page, fetchPublic, AbortSignal.timeout(25000));
  if (!product.name || !product.image || product.sourceUrl !== page) throw new Error('Incomplete listing or unexpected redirect.');
  const description = product.description?.split(/[.!?]/)[0]?.slice(0, 125) || null;
  products.push({ ...product, description, capturedOn: new Date().toISOString().slice(0, 10) });
}
await writeFile(new URL('../server/catalog.json', import.meta.url), JSON.stringify(products) + '\n');
