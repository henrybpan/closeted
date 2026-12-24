import { describe, expect, it } from 'vitest';
import { SHOP, SNEAKERS, SNEAKERS_PAGE } from './testing/fixtureShop.js';
import { decodePage, readProduct } from './readProduct.js';
import { readJsonLd } from './jsonLd.js';
import { priceOfOffers } from './price.js';

const PAGE = 'https://shop.example.com/p/boot';
const ld = (...data: unknown[]) => data.map((d) => `<script type="application/ld+json">${typeof d === 'string' ? d : JSON.stringify(d)}</script>`).join('');
const read = (html: string, url = PAGE) => readProduct(html, url);
const boot = { '@type': 'Product', name: 'Chelsea boot', offers: { price: 120, priceCurrency: 'GBP' } };

describe('reading a product page', () => {
  it('bounds type and variant lists before filtering malformed entries', () => {
    const types = [...Array(60).fill(null), 'Product'];
    expect(read(ld({ ...boot, '@type': types })).name).toBeNull();
    const variants = [...Array(500).fill(null), { color: 'Red' }];
    expect(read(ld({ ...boot, hasVariant: variants })).color).toBeNull();
  });
  it('observes the same budget for referenced fields and inline fields', () => {
    const brand = [...Array(60).fill(null), { '@id': 'maker' }];
    const maker = { '@id': 'maker', name: 'Studio' };
    expect(read(ld({ ...boot, brand }, maker)).brand).toBeNull();
    expect(read(ld({ ...boot, brand: brand.slice(1) }, maker)).brand).toBe('Studio');
  });
  it('caps nested offers before queueing them', () => {
    const many = Array(150000).fill(null);
    many[0] = { price: 42, priceCurrency: 'USD' };
    expect(priceOfOffers({ offers: many })).toEqual({ amount: 42, currency: 'USD' });
  });
  it('keeps the document-wide object budget across graph levels', () => {
    const graph = Array.from({ length: 2100 }, (_, i) => ({ mainEntity: { name: String(i) } }));
    expect(readJsonLd([JSON.stringify({ '@graph': graph })]).nodes).toHaveLength(3000);
  });
  it('combines a Product and its ProductGroup', () => {
    expect(read(SNEAKERS_PAGE, SNEAKERS)).toEqual({
      name: 'Court sneakers', brand: 'Example Atelier', category: null, color: 'Blue Night', description: 'Nappa leather and suede sneakers.',
      material: 'Upper: 100% Calf Leather - Lining: 100% Cotton - Sole: 100% Rubber', price: { amount: 420, currency: 'USD' },
      images: [`${SHOP}/media/large/X100_front.jpg`, `${SHOP}/media/large/X100_side.jpg`],
    });
  });
  it('finds products in @graph, arrays, mainEntity and by @id', () => {
    expect(read(ld({ '@graph': [{ '@type': 'WebSite', name: 'Shop' }, { ...boot, brand: { '@id': '#b' } }, { '@id': '#b', '@type': 'Brand', name: 'Bootery' }] }))).toMatchObject({ name: 'Chelsea boot', brand: 'Bootery' });
    expect(read(ld([[boot]])).name).toBe('Chelsea boot');
    expect(read(ld({ '@type': 'ItemPage', mainEntity: { ...boot, '@type': 'https://schema.org/Product' } })).name).toBe('Chelsea boot');
  });
  it('picks the page\'s own product over recommendations', () => {
    const other = { ...boot, name: 'Other shoe', url: 'https://shop.example.com/p/other', color: 'Red' };
    const own = { ...boot, url: '/p/boot' };
    expect(read(ld(other, own))).toMatchObject({ name: 'Chelsea boot', color: null });
    expect(read(ld({ ...boot, isRelatedTo: [other], isSimilarTo: other })).color).toBeNull();
    expect(read(ld({ '@type': 'ItemList', itemListElement: [{ item: other }] })).name).toBeNull();
  });
  it('uses the variant named in the link', () => {
    const group = { '@type': 'ProductGroup', name: 'Tee', hasVariant: [
      { '@type': 'Product', name: 'Tee - Red', color: 'Red', image: '/red.jpg', offers: { url: `${PAGE}?variant=1`, price: '10', priceCurrency: 'EUR' } },
      { '@type': 'Product', name: 'Tee - Green', color: 'Green', image: '/green.jpg', offers: { url: `${PAGE}?variant=2`, price: '12', priceCurrency: 'EUR' } },
    ] };
    expect(read(ld(group), `${PAGE}?variant=2`)).toMatchObject({ name: 'Tee', color: 'Green', price: { amount: 12, currency: 'EUR' }, images: ['https://shop.example.com/green.jpg'] });
    expect(read(ld(group))).toMatchObject({ name: 'Tee', color: 'Red' });
  });
  it.each([
    [{ price: '1,299.00', priceCurrency: 'USD' }, { amount: 1299, currency: 'USD' }],
    [{ price: '1.299,50', priceCurrency: 'eur' }, { amount: 1299.5, currency: 'EUR' }],
    [{ price: '59,95 €' }, { amount: 59.95, currency: 'EUR' }],
    [{ price: '$40' }, { amount: 40, currency: null }],
    [{ price: '1.299', priceCurrency: 'EUR' }, { amount: 1299, currency: 'EUR' }],
    [{ price: '12.500', priceCurrency: 'KWD' }, { amount: 12.5, currency: 'KWD' }],
    [{ price: '89.9900', priceCurrency: 'USD' }, { amount: 89.99, currency: 'USD' }],
    [{ '@type': 'AggregateOffer', lowPrice: 30, highPrice: 50, priceCurrency: 'USD' }, { amount: 30, currency: 'USD' }],
    [[{ availability: 'x' }, { priceSpecification: [{ priceType: 'https://schema.org/ListPrice', price: 90, priceCurrency: 'USD' }, { price: 70, priceCurrency: 'USD' }] }], { amount: 70, currency: 'USD' }],
    [{ '@type': 'AggregateOffer', offers: [{ price: 15, priceCurrency: 'USD' }] }, { amount: 15, currency: 'USD' }],
    [{ price: 0, priceCurrency: 'USD' }, null], [{ price: 'Sold out' }, null], [{ price: -5 }, null], [{ price: 1e12, priceCurrency: 'USD' }, null], [null, null],
  ])('reads the price in %j', (offers, price) => expect(read(ld({ ...boot, offers })).price).toEqual(price));

  it('falls back to Open Graph and other tags', () => {
    expect(read(`<title>x</title><meta property="og:title" content="Wool &amp; silk scarf | Knit Co"><meta property="og:site_name" content="Knit Co"><meta property="og:image" content="//cdn.example.com/s.jpg">
      <meta property="product:price:amount" content="35.00"><meta property="product:price:currency" content="EUR"><meta property="product:brand" content="Knit Co"><meta property="product:color" content="Rust">
      <meta property="product:material" content="Wool"><meta property="product:category" content="Scarves"><meta name="description" content="Warm.">`)).toEqual({
      name: 'Wool & silk scarf', brand: 'Knit Co', category: 'Scarves', color: 'Rust', material: 'Wool', description: 'Warm.', price: { amount: 35, currency: 'EUR' }, images: ['https://cdn.example.com/s.jpg'],
    });
  });
  it('trims the shop from a heading even if the page never names it', () => {
    const html = '<meta property="og:type" content="product"><meta property="og:title" content="Crew Neck Tee | SHOP US">';
    expect(read(html, 'https://www.shop.com/p/tee').name).toBe('Crew Neck Tee');
    expect(read(html.replace('Crew Neck Tee | SHOP US', 'Shop coat - Black'), 'https://www.shop.com/p/coat').name).toBe('Shop coat - Black');
  });
  it('reads microdata and breadcrumbs', () => {
    const html = `<div itemscope itemtype="https://schema.org/Product"><meta itemprop="name" content="Linen shirt"><link itemprop="image" href="/l.jpg"><meta itemprop="color" content="White">
      <span itemprop="price" content="80">80</span><meta itemprop="priceCurrency" content="USD"></div>${ld({ '@type': 'BreadcrumbList', itemListElement: [{ name: 'Men' }, { item: { name: 'Shirts' } }] })}`;
    expect(read(html)).toMatchObject({ name: 'Linen shirt', color: 'White', price: { amount: 80, currency: 'USD' }, images: ['https://shop.example.com/l.jpg'], category: 'Men > Shirts' });
  });
  it('reads material and colour from additional properties', () => {
    expect(read(ld({ ...boot, additionalProperty: [{ name: 'Fabric composition', value: '100% wool' }, { name: 'Colour', value: 'Moss' }] }))).toMatchObject({ material: '100% wool', color: 'Moss' });
  });
  it('spells out a brand only when the initials match the shop', () => {
    expect(read(ld({ ...boot, brand: 'EA', seller: { name: 'Example Atelier' } })).brand).toBe('Example Atelier');
    expect(read(`<meta property="og:site_name" content="Big Store">${ld({ ...boot, brand: 'EA' })}`).brand).toBe('EA');
    expect(read(`<meta property="og:site_name" content="Big Store">${ld(boot)}`).brand).toBeNull();
  });
  it('survives broken, hostile and oversized data', () => {
    expect(read(ld('{ nope', '{"@type":"Product","name":"Line\nbreak"}')).name).toBe('Line break');
    expect(read(ld(`<!-- ${JSON.stringify(boot)} -->`)).name).toBe('Chelsea boot');
    expect(read(ld({ ...boot, name: '<img src=x onerror=alert(1)>Boot &amp; co‮\u0000' })).name).toBe('Boot & co');
    expect(read(ld({ ...boot, name: 'x'.repeat(9000) })).name!.length).toBeLessThanOrEqual(200);
    expect(read(ld({ ...boot, name: { a: 1 }, color: [null, 7, {}], brand: 5, image: [{}, 3, null] })).images).toEqual([]);
    expect(read(ld(`{"__proto__":{"name":"polluted"},"@type":"Product","constructor":{}}`)).name).toBeNull();
    expect(({} as { name?: string }).name).toBeUndefined();
    // Thousands of records sharing one enormous, empty-looking text must not be re-read for each.
    const crowd = Array.from({ length: 2500 }, () => ({ '@type': 'Product', name: 'Crowd', brand: { '@id': '#big' }, manufacturer: { '@id': '#big' }, color: { '@id': '#big' } }));
    const before = performance.now();
    expect(read(ld([...crowd, { '@id': '#big', name: '<a>'.repeat(600_000) }])).brand).toBeNull();
    expect(performance.now() - before).toBeLessThan(1500);
    const deep = `${'['.repeat(50_000)}${']'.repeat(50_000)}`;
    expect(() => read(ld(deep, `{"@graph":${deep}}`, 'null', '3', '"x"'))).not.toThrow();
    const loop = [{ '@id': '#a', '@type': 'Product', name: 'Loop', brand: { '@id': '#a' } }];
    expect(read(ld(loop)).name).toBe('Loop');
  });
  it('keeps only public photo addresses', () => {
    expect(read(ld({ ...boot, image: ['http://127.0.0.1/a.jpg', 'data:image/png;base64,xx', 'file:///x', 'https://u:p@cdn.example.com/x', { url: 'http://cdn.example.com/ok.jpg' }, { contentUrl: '/b.jpg' }] })).images)
      .toEqual(['https://cdn.example.com/ok.jpg', 'https://shop.example.com/b.jpg']);
  });
  it('finds nothing on an ordinary or blocked page', () => {
    expect(read('<title>About us</title><p>Hello')).toMatchObject({ name: null, price: null, images: [] });
    expect(read('')).toMatchObject({ name: null });
  });
  it('decodes older character sets', () => {
    expect(decodePage(Buffer.from('caf\xe9', 'latin1'), 'text/html; charset=iso-8859-1')).toBe('café');
    expect(decodePage(Buffer.from('<meta charset="windows-1252">caf\xe9', 'latin1'), 'text/html')).toContain('café');
    expect(decodePage(Buffer.from('café'), 'text/html; charset=made-up')).toBe('café');
  });
});
