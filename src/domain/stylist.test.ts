import { describe, expect, it } from 'vitest';
import { makeItem } from '../test/factory';
import { parseBrief } from './brief';
import { SAMPLE_ITEMS } from './samples';
import { alternatives, resolvePieces, suggestLooks, warmthTarget } from './stylist';
import type { Item, Pieces } from './types';

const brief = (t: string, items: readonly Item[] = SAMPLE_ITEMS) => parseBrief(t, { unit: 'F', items });
const ask = (t: string, opts = {}, items: readonly Item[] = SAMPLE_ITEMS) =>
  suggestLooks(items, brief(t, items), { count: 3, seed: 1, ...opts });
const get = (p: Pieces, items = SAMPLE_ITEMS) => resolvePieces(p, items);

describe('suggestLooks', () => {
  it('builds three different complete looks for dinner at 60 degrees', () => {
    const { looks } = ask('dinner tonight, 60 degrees outside');
    expect(looks).toHaveLength(3);
    for (const l of looks) {
      const p = get(l.pieces);
      expect(p.top ?? p.layer).toBeDefined();
      expect(p.bottom?.type).not.toBe('Shorts');
      expect(p.shoes).toBeDefined();
      expect(p.outer ?? p.layer).toBeDefined();
      expect(l.reasons.length).toBeGreaterThanOrEqual(2);
      expect(l.title).not.toBe('');
    }
    expect(new Set(looks.map((l) => `${l.pieces.top}|${l.pieces.bottom}`)).size).toBe(3);
  });
  it('dresses for heat', () => {
    for (const l of ask('picnic, 88 degrees').looks) {
      expect(l.pieces.outer).toBeUndefined();
      expect(l.pieces.layer).toBeUndefined();
    }
    expect(ask('picnic, 88 degrees').looks[0]!.pieces.bottom).toBe('sample-olive-shorts');
  });
  it('layers for cold', () => {
    for (const l of ask('walk, 30 degrees').looks) {
      expect(l.pieces.outer).toBeDefined();
      expect(l.pieces.layer).toBeDefined();
    }
  });
  it('keeps suede out of the rain and reaches for the trench', () => {
    const { looks } = ask('office, 55 degrees, rain');
    expect(looks.every((l) => l.pieces.shoes !== 'sample-suede-loafers')).toBe(true);
    expect(looks.some((l) => l.pieces.outer === 'sample-trench-coat')).toBe(true);
  });
  it('is repeatable for a seed and changes with another', () => {
    const a = ask('brunch, 65 degrees').looks.map((l) => l.pieces);
    expect(ask('brunch, 65 degrees').looks.map((l) => l.pieces)).toEqual(a);
    const seen = a;
    const b = ask('brunch, 65 degrees', { seed: 2, seen }).looks.map((l) => l.pieces);
    expect(b).not.toEqual(a);
    const pair = (p: Pieces) => `${p.top}|${p.layer}|${p.bottom}`;
    expect(b.filter((p) => a.map(pair).includes(pair(p)))).toHaveLength(0);
  });
  it('keeps held pieces in every look, even unlikely ones', () => {
    const held = { bottom: 'sample-olive-shorts', layer: 'sample-cable-knit' };
    const { looks } = ask('black tie, 40 degrees', { held });
    expect(looks).toHaveLength(3);
    for (const l of looks) expect(l.pieces).toMatchObject(held);
  });
  it('uses requested pieces and drops ruled-out ones', () => {
    const { looks } = ask('dinner with my trench, 60 degrees, no jeans');
    for (const l of looks) {
      expect(l.pieces.outer).toBe('sample-trench-coat');
      expect(get(l.pieces).bottom?.type).not.toBe('Jeans');
    }
  });
  it('ignores a held piece that has been deleted', () => {
    const { looks } = ask('dinner', { held: { shoes: 'gone' } });
    expect(looks[0]!.pieces.shoes).not.toBe('gone');
  });
  it('says so when the closet cannot meet the dress code', () => {
    const { caveats } = ask('black tie gala, 65 degrees');
    expect(caveats.join(' ')).toMatch(/dressy|formal/i);
  });
  it('says so when nothing is warm enough', () => {
    const items = [makeItem(), makeItem({ category: 'bottoms', type: 'Jeans', color: 'denim', warmth: 2 })];
    const { looks, caveats } = ask('walk, 20 degrees', {}, items);
    expect(looks).toHaveLength(1);
    expect(caveats.join(' ')).toMatch(/warm/i);
    expect(caveats.join(' ')).toMatch(/shoes/i);
  });
  it('returns nothing, with a reason, for an empty or one-sided closet', () => {
    expect(ask('dinner', {}, [])).toMatchObject({ looks: [] });
    const shoesOnly = [makeItem({ category: 'shoes', type: 'Sneakers' })];
    const r = ask('dinner', {}, shoesOnly);
    expect(r.looks).toEqual([]);
    expect(r.caveats[0]).toMatch(/top/i);
  });
  it('treats a dress as a whole outfit', () => {
    const dress = makeItem({ category: 'dresses', type: 'Evening dress', color: 'burgundy', formality: 5, warmth: 2, name: 'Silk dress' });
    const { looks } = ask('wedding, 70 degrees', { held: { dress: dress.id } }, [...SAMPLE_ITEMS, dress]);
    for (const l of looks) {
      expect(l.pieces.dress).toBe(dress.id);
      expect(l.pieces.top).toBeUndefined();
      expect(l.pieces.bottom).toBeUndefined();
    }
  });
  it('wears a pullover on its own but never a cardigan', () => {
    const jeans = makeItem({ category: 'bottoms', type: 'Jeans', color: 'denim', warmth: 2 });
    const knit = makeItem({ category: 'knitwear', type: 'Crewneck', color: 'navy', warmth: 3 });
    const cardi = makeItem({ category: 'knitwear', type: 'Cardigan', color: 'olive', warmth: 3 });
    expect(ask('coffee', {}, [jeans, knit]).looks[0]!.pieces).toEqual({ layer: knit.id, bottom: jeans.id });
    expect(ask('coffee', {}, [jeans, cardi]).looks).toEqual([]);
  });
  it('stays quick with a large closet', () => {
    const big = Array.from({ length: 12 }, (_, k) => SAMPLE_ITEMS.map((i) => ({ ...i, id: `${i.id}-${k}` }))).flat();
    const t0 = performance.now();
    expect(ask('dinner, 60 degrees', {}, big).looks).toHaveLength(3);
    expect(performance.now() - t0).toBeLessThan(1500);
  });
  it('only makes claims that match the pieces', () => {
    for (let seed = 1; seed < 12; seed++) {
      for (const l of ask('dinner, 60 degrees, rain', { seed }).looks) {
        const p = get(l.pieces);
        const text = l.reasons.join(' ');
        if (/burgundy/i.test(text)) expect(Object.values(p).some((i) => i.color === 'burgundy')).toBe(true);
        if (/trench/i.test(text)) expect(p.outer?.type).toBe('Trench coat');
      }
    }
  });
});

describe('judgement', () => {
  const many = (t: string) => Array.from({ length: 8 }, (_, seed) => ask(t, { seed }).looks).flat();
  it('does not pile a knit and a jacket on at 70 degrees', () => {
    const doubled = many('museum, 70 degrees').filter((l) => l.pieces.outer && l.pieces.layer);
    expect(doubled.length).toBeLessThanOrEqual(3);
  });
  it('does not put a cap or belt in every look', () => {
    const looks = many('coffee, 60 degrees');
    const capped = looks.filter((l) => l.pieces.accessory).length;
    expect(capped).toBeGreaterThan(0);
    expect(capped).toBeLessThan(looks.length * 0.75);
  });
  it('writes the occasion as a person would', () => {
    const text = (t: string) => many(t).flatMap((l) => l.reasons).join(' ');
    expect(text('office, 60 degrees')).toContain('for the office');
    expect(text('hike, 50 degrees')).toContain('for a hike');
    expect(text('dinner, 60 degrees')).toContain('for dinner');
  });
});

describe('alternatives', () => {
  it('ranks other pieces for one slot around the rest of the look', () => {
    const b = brief('dinner, 60 degrees');
    const look = ask('dinner, 60 degrees').looks[0]!;
    const alt = alternatives(SAMPLE_ITEMS, look.pieces, 'bottom', b);
    expect(alt.map((i) => i.id)).not.toContain(look.pieces.bottom);
    expect(alt).toHaveLength(4);
    expect(alt.at(-1)!.type).toBe('Shorts');
  });
  it('returns nothing when the slot has no other piece', () => {
    const only = makeItem({ category: 'shoes', type: 'Boots' });
    expect(alternatives([only], { shoes: only.id }, 'shoes', brief(''))).toEqual([]);
  });
});

describe('warmthTarget', () => {
  it('rises as it gets colder and stays bounded', () => {
    expect(warmthTarget(85)).toBeLessThan(warmthTarget(60));
    expect(warmthTarget(60)).toBeLessThan(warmthTarget(35));
    expect(warmthTarget(-40)).toBe(warmthTarget(-60));
  });
});
