import { describe, expect, it } from 'vitest';
import { publicUrl, readLink, siteOf } from './productLink.js';

const url = (text: string) => { const r = readLink(text); return 'url' in r ? r.url : r.problem; };

describe('product links', () => {
  it('accepts links the way people paste them', () => {
    expect(url('https://shop.example.com/p/boot.html')).toBe('https://shop.example.com/p/boot.html');
    expect(url('  shop.example.com/p/boot  ')).toBe('https://shop.example.com/p/boot');
    expect(url('http://shop.example.com/p')).toBe('https://shop.example.com/p');
    expect(url('http://shop.example.com:80/p')).toBe('https://shop.example.com/p');
    expect(url('Look at these! https://shop.example.com/p/boot. So good')).toBe('https://shop.example.com/p/boot');
  });
  it('drops tracking, personal and secret parts but keeps what picks the product', () => {
    expect(url('https://shop.example.com/p?variant=42&utm_source=x&fbclid=y&color=Blue%20Night&gclid=z#reviews'))
      .toBe('https://shop.example.com/p?variant=42&color=Blue%20Night');
    expect(url('https://shop.example.com/p?accessToken=1&PHPSESSID=2&sid=3&email=4&api_key=5&ref=6&id=7')).toBe('https://shop.example.com/p?id=7');
    expect(url('https://shop.example.com/p?who=me%40mail.com&t=eyJhbGciOi.a.b&pid=9')).toBe('https://shop.example.com/p?pid=9');
    expect(url(`https://shop.example.com/p?x=${'a'.repeat(101)}`)).toBe('https://shop.example.com/p');
    expect(url('https://shop.example.com/p;jsessionid=ABC123?size=9')).toBe('https://shop.example.com/p?size=9');
    expect(url('https://shop.example.com/p?%E0%A4%A=1&id=2')).toBe('https://shop.example.com/p?id=2');
  });
  it.each([
    ['', 'empty'], ['   ', 'empty'], ['blue boots', 'not-a-link'], ['javascript:alert(1)', 'not-a-link'], ['ftp://shop.example.com/x', 'not-a-link'],
    ['file:///etc/passwd', 'not-a-link'], ['data:text/html,hi', 'not-a-link'], [`https://shop.example.com/${'a'.repeat(2100)}`, 'too-long'],
    ['https://user:pass@shop.example.com/', 'not-public'], ['https://shop.example.com:8443/', 'not-public'], ['http://shop.example.com:22/', 'not-public'],
    ['http://localhost/', 'not-public'], ['http://shop.local/', 'not-public'], ['http://metadata.google.internal/', 'not-public'], ['http://intranet/', 'not-public'],
    ['http://127.0.0.1/', 'not-public'], ['http://2130706433/', 'not-public'], ['http://0x7f.1/', 'not-public'], ['http://0177.0.0.1/', 'not-public'],
    ['http://8.8.8.8/', 'not-public'], ['http://[::1]/', 'not-public'], ['http://[::ffff:169.254.169.254]/', 'not-public'], ['http://１２７.０.０.１/', 'not-public'],
    ['https://shop.example.com./', 'not-public'], ['https://x.onion/', 'not-public'],
  ])('refuses %s', (text, problem) => expect(url(text)).toBe(problem));

  it('checks page-supplied addresses without editing them', () => {
    expect(publicUrl('https://cdn.example.com/a.jpg?sig=abc')?.href).toBe('https://cdn.example.com/a.jpg?sig=abc');
    expect(publicUrl('//cdn.example.com/a.jpg', 'https://shop.example.com/p')?.href).toBe('https://cdn.example.com/a.jpg');
    expect(publicUrl('http://10.0.0.1/a.jpg')).toBeNull();
    expect(publicUrl('http://')).toBeNull();
  });
  it('names the shop', () => {
    expect(siteOf('https://www.example.com/p')).toBe('example.com');
    expect(siteOf('nope')).toBe('');
  });
});
