import { describe, expect, it } from 'vitest';
import { countByCategory, filterItems, groupItems, packRows, NO_FILTERS } from './filter';
import { SAMPLE_ITEMS } from './samples';

const names = (q: string) => filterItems(SAMPLE_ITEMS, { ...NO_FILTERS, query: q }).map((i) => i.name);

describe('closet filtering', () => {
  it('matches every word across name, colour, type, fabric and notes', () => {
    expect(names('navy knit')).toEqual(['Navy half zip']);
    expect(names('SUEDE')).toEqual(['White sneakers', 'Brown suede loafers']);
    expect(names('smart casual outerwear')).toEqual(['Caramel corduroy trucker', 'Black leather bomber']);
    expect(names('kimono')).toEqual([]);
  });
  it('ignores accents and stray spaces', () => {
    expect(names('  pique ')).toEqual(['Navy polo']);
  });
  it('combines category, colour and formality', () => {
    const got = filterItems(SAMPLE_ITEMS, { query: '', category: 'bottoms', color: 'olive', formality: 1 });
    expect(got.map((i) => i.name)).toEqual(['Olive shorts']);
  });
  it('counts by category and leaves out empty groups', () => {
    const counts = countByCategory(SAMPLE_ITEMS);
    expect(counts.outerwear).toBe(5);
    expect(counts.dresses).toBe(0);
    expect(groupItems(SAMPLE_ITEMS).map((g) => [g.id, g.items.length])).toEqual([
      ['outerwear', 5], ['tops', 5], ['knitwear', 5], ['bottoms', 5], ['shoes', 3], ['accessories', 2],
    ]);
  });
  it('puts small neighbouring groups on one rail', () => {
    const rows = packRows(groupItems(SAMPLE_ITEMS), 5);
    expect(rows.map((r) => r.map((g) => g.id))).toEqual([
      ['outerwear'], ['tops'], ['knitwear'], ['bottoms'], ['shoes', 'accessories'],
    ]);
    expect(packRows([], 5)).toEqual([]);
  });
});
