import { describe, expect, it } from 'vitest';
import { makeItem } from '../test/factory';
import { analyseGaps } from './gaps';
import { SAMPLE_ITEMS } from './samples';

describe('analyseGaps', () => {
  it('reports how the sample closet covers each situation', () => {
    const { situations } = analyseGaps(SAMPLE_ITEMS);
    const by = Object.fromEntries(situations.map((s) => [s.id, s]));
    expect(by.weekend!.status).toBe('covered');
    expect(by.formal!.status).toBe('missing');
    expect(by.formal!.detail).toMatch(/\w/);
  });
  it('ranks additions by the outfits they would open up', () => {
    const { additions } = analyseGaps(SAMPLE_ITEMS);
    expect(additions.length).toBeGreaterThan(2);
    expect(additions.length).toBeLessThanOrEqual(5);
    for (const a of additions) {
      expect(a.unlocks).toBeGreaterThan(0);
      expect(a.why).toMatch(/\w/);
    }
    expect(additions.map((a) => a.name)).not.toContain('White tee');
  });
  it('responds to what is owned', () => {
    const noShoes = SAMPLE_ITEMS.filter((i) => i.category !== 'shoes');
    expect(analyseGaps(noShoes).additions[0]!.category).toBe('shoes');
    const suited = [...SAMPLE_ITEMS,
      makeItem({ category: 'outerwear', type: 'Blazer', color: 'navy', formality: 5, warmth: 3 }),
      makeItem({ category: 'tops', type: 'Shirt', color: 'white', formality: 5, warmth: 2 }),
      makeItem({ category: 'bottoms', type: 'Tailored trousers', color: 'navy', formality: 5, warmth: 2 }),
      makeItem({ category: 'shoes', type: 'Dress shoes', color: 'black', formality: 5, warmth: 2 })];
    expect(analyseGaps(suited).situations.find((s) => s.id === 'formal')!.status).not.toBe('missing');
  });
  it('counts how hard each piece works', () => {
    const { workhorses, idle } = analyseGaps(SAMPLE_ITEMS);
    expect(workhorses.map((w) => w.item.category).slice(1)).toEqual(['bottoms', 'shoes']);
    expect(workhorses).toHaveLength(3);
    expect(workhorses[0]!.count).toBeGreaterThanOrEqual(idle[0]!.count);
    expect(workhorses.map((w) => w.item.id)).not.toContain(idle[0]!.item.id);
  });
  it('starts from the basics when the closet is empty or tiny', () => {
    const empty = analyseGaps([]);
    expect(empty.situations.every((s) => s.status === 'missing')).toBe(true);
    expect(new Set(empty.additions.map((a) => a.category)).size).toBeGreaterThanOrEqual(3);
    expect(empty.workhorses).toEqual([]);
    expect(analyseGaps([makeItem()]).additions.length).toBeGreaterThan(0);
  });
});
