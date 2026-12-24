import sharp from 'sharp';
import { ImportError } from '../importError.js';

/**
 * An invented shop for tests. It stands in for the network only: the request checks, page reading and photo
 * handling around it are the real ones. The markup follows a common luxury-shop layout: a two-type Product,
 * a ProductGroup with the material, relative photos and an abbreviated brand.
 */
export const SHOP = 'https://www.atelier.example.com';
export const SNEAKERS = `${SHOP}/en-us/court-sneakers-X100.html`;

const photos = ['/media/large/X100_front.jpg', '/media/large/X100_side.jpg'];
/** @param {string} size */
const variant = (size) => ({
  '@type': 'Product', name: `Court sneakers - ${size}`, sku: `X100-${size}`, size, image: photos,
  offers: { '@type': 'Offer', url: `${SNEAKERS}?color=T1&size=${size}`, priceCurrency: 'USD', price: '420.00' },
});

export const SNEAKERS_PAGE = `<!doctype html><html><head><title>Court sneakers | Example Atelier</title>
<meta property="og:type" content="product"><meta property="og:site_name" content="Example Atelier"><meta property="og:title" content="Court sneakers Blue Night">
<script type="application/ld+json">${JSON.stringify({
    '@context': 'http://schema.org/', '@type': ['Product', 'BreadcrumbList'], name: 'Court sneakers', description: 'Nappa leather and suede sneakers.',
    sku: 'X100-6', brand: { '@type': 'Thing', name: 'EA' }, image: photos, color: 'Blue Night',
    offers: { '@type': 'Offer', priceCurrency: 'USD', price: '420.00' }, seller: { '@type': 'Organization', name: 'Example Atelier' },
  })}</script>
<script type="application/ld+json">${JSON.stringify({
    '@context': 'http://schema.org/', '@type': 'ProductGroup', name: 'Court sneakers', description: 'Nappa leather and suede sneakers.', url: SNEAKERS, color: '',
    brand: { '@type': 'Thing', name: 'EA' }, image: photos, productGroupID: 'X100', material: 'Upper: 100% Calf Leather - Lining: 100% Cotton - Sole: 100% Rubber',
    hasVariant: [variant('6'), variant('7')],
  })}</script></head><body><h1>Court sneakers</h1></body></html>`;

/** @type {Record<string, string>} */
const PAGES = {
  '/en-us/court-sneakers-X100.html': SNEAKERS_PAGE,
  '/plain-scarf': '<title>Scarf</title><meta property="og:type" content="product"><meta property="og:title" content="Long scarf"><meta property="og:image" content="/media/missing.jpg">',
  '/about': '<title>About us</title><p>We make shoes.</p>',
};

/** A navy sneaker on white, as shops photograph them. */
export const shoePhoto = () => sharp({ create: { width: 1200, height: 1500, channels: 3, background: '#fff' } })
  .composite([
    { input: { create: { width: 400, height: 320, channels: 3, background: '#20273f' } }, left: 190, top: 600 },
    { input: { create: { width: 840, height: 160, channels: 3, background: '#20273f' } }, left: 190, top: 760 },
    { input: { create: { width: 860, height: 70, channels: 3, background: '#c9b58e' } }, left: 180, top: 910 },
  ]).jpeg({ quality: 90 }).toBuffer();

/** @type {import('../fetchPublic.js').FetchPublic} */
export const fetchFromShop = async (url) => {
  const { origin, pathname } = new URL(url);
  if (origin !== SHOP) throw new ImportError('unreachable');
  if (pathname === '/closed-door') throw new ImportError('blocked');
  if (photos.includes(pathname)) return { url, contentType: 'image/jpeg', body: await shoePhoto() };
  const page = PAGES[pathname];
  if (!page) throw new ImportError('not_found');
  return { url, contentType: 'text/html; charset=utf-8', body: Buffer.from(page) };
};
