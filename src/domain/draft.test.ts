import { describe, expect, it } from 'vitest';
import { makeItem } from '../test/factory';
import { applySuggestion, BLANK, draftOf, formatPrice, readDetails } from './draft';

describe('the form', () => {
  it('opens older pieces that have no shop details', () => {
    const draft = draftOf(makeItem({ name: 'Old tee' }));
    expect(draft).toMatchObject({ name: 'Old tee', brand: '', shade: '', amount: '', currency: '', link: '' });
    expect(readDetails(draft)).toEqual({ details: {}, problems: {} });
  });
  it('round-trips shop details', () => {
    const details = { brand: 'Atelier', shade: 'Blue Night', price: { amount: 420.5, currency: 'EUR' }, link: 'https://shop.example.com/p?variant=2' };
    expect(readDetails(draftOf(makeItem(details)))).toEqual({ details, problems: {} });
  });
  it.each([['1,299.00', 1299], ['1299,5', 1299.5], [' 40 ', 40], ['1 299', 1299], ['0', 0]])('reads the price %s', (amount, value) => {
    expect(readDetails({ ...BLANK, amount, currency: 'usd' }).details.price).toEqual({ amount: value, currency: 'USD' });
  });
  it('explains prices and links it cannot keep', () => {
    expect(readDetails({ ...BLANK, amount: 'cheap', currency: 'USD' }).problems.price).toMatch(/number/);
    expect(readDetails({ ...BLANK, amount: '-4', currency: 'USD' }).problems.price).toMatch(/number/);
    expect(readDetails({ ...BLANK, amount: '10' }).problems.price).toMatch(/currency/);
    expect(readDetails({ ...BLANK, amount: '10', currency: 'dollars' }).problems.price).toMatch(/currency/);
    expect(readDetails({ ...BLANK, currency: 'USD' })).toEqual({ details: {}, problems: {} });
    expect(readDetails({ ...BLANK, link: 'javascript:alert(1)' }).problems.link).toBeTruthy();
    expect(readDetails({ ...BLANK, link: 'shop.example.com/p?utm_source=x' }).details.link).toBe('https://shop.example.com/p');
  });
  it('keeps what the wearer typed and clears what an earlier link filled in', () => {
    const typed = { ...BLANK, name: 'My shoes', brand: 'Old brand', notes: 'Gift', color: 'red' as const };
    const next = applySuggestion(typed, { name: 'Court sneakers', category: 'shoes', type: 'Sneakers', warmth: 2, formality: 2 }, new Set(['name', 'notes']));
    expect(next).toMatchObject({ name: 'My shoes', brand: '', notes: 'Gift', color: 'white', category: 'shoes', type: 'Sneakers' });
    const kept = applySuggestion({ ...BLANK, category: 'bottoms', type: 'Jeans', amount: '5', currency: 'EUR' }, { category: 'shoes', type: 'Sneakers', warmth: 5, amount: '9', currency: 'USD' }, new Set(['type', 'amount']));
    expect(kept).toMatchObject({ category: 'bottoms', type: 'Jeans', warmth: BLANK.warmth, amount: '5', currency: 'EUR' });
  });
  it('writes prices the local way, and never breaks on a bad one', () => {
    expect(formatPrice({ amount: 850, currency: 'USD' })).toMatch(/850$/);
    expect(formatPrice({ amount: 12.5, currency: 'EUR' })).toMatch(/12[.,]50/);
    expect(formatPrice({ amount: 5, currency: '??' })).toBe('5 ??');
  });
});
