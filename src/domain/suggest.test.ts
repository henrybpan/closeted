import { describe, expect, it } from 'vitest';
import { CATEGORIES } from './catalog';
import { classify } from './classify';
import { readFabric, readShade } from './productWords';
import { suggest, type ProductFacts } from './suggest';

const facts = (over: Partial<ProductFacts> = {}): ProductFacts => ({ sourceUrl: 'https://shop.example.com/p', name: null, brand: null, category: null, color: null, material: null, description: null, price: null, ...over });

describe('kind of piece', () => {
  it.each([
    ['Court sneakers', 'shoes', 'Sneakers'], ['Shirt dress', 'dresses', 'Casual dress'], ['Denim shirt', 'tops', 'Shirt'], ['Unisex Crew Neck T-Shirt', 'tops', 'T-shirt'],
    ['Cap-toe boots', 'shoes', 'Boots'], ['Dress shoes', 'shoes', 'Dress shoes'], ['Dress pants', 'bottoms', 'Tailored trousers'], ['Merino turtleneck sweater', 'knitwear', 'Roll neck'],
    ['Cable knit jumper', 'knitwear', 'Chunky knit'], ['Leather biker jacket', 'outerwear', 'Leather jacket'], ['Jacket with hood and belt', 'outerwear', 'Jacket'], ['Belt bag', 'accessories', 'Bag'],
    ['Oxford shirt', 'tops', 'Shirt'], ['Leather Oxfords', 'shoes', 'Dress shoes'], ['Quarter-zip fleece', 'knitwear', 'Half zip'], ['Boots in black leather', 'shoes', 'Boots'], ['Wide-leg jeans, blue', 'bottoms', 'Jeans'],
    ['Down vest', 'outerwear', 'Gilet'], ['Swim shorts', 'bottoms', 'Shorts'], ['Satin evening gown', 'dresses', 'Evening dress'], ['Silver hoop earrings', 'accessories', 'Jewellery'],
  ])('reads %s', (name, category, type) => expect(classify([name])).toEqual({ category, type }));

  it('uses the shop\'s section when the name is no help, and says when only the category is known', () => {
    expect(classify(['Air 90', 'Men > Shoes > Sneakers'])).toEqual({ category: 'shoes', type: 'Sneakers' });
    expect(classify(["Air 90 Men's Shoes", null, 'A running shoe for every day.'])).toEqual({ category: 'shoes', type: 'Sneakers' });
    expect(classify(["Air 90 Men's Shoes"])).toEqual({ category: 'shoes', type: null });
    expect(classify(['Scented candle', null])).toBeNull();
  });
  it('only ever names types the closet has', () => {
    for (const name of ['sneakers', 'trench', 'parka', 'polo', 'gown', 'hoodie', 'chinos', 'watch', 'mules', 'leggings', 'tote', 'beanie', 'overalls', 'camisole', 'blouse', 'peacoat', 'raincoat']) {
      const kind = classify([name])!;
      expect(CATEGORIES.find((c) => c.id === kind.category)?.types, name).toContain(kind.type);
    }
  });
});

describe('shades', () => {
  it.each([
    ['Blue Night', 'navy'], ['Midnight', 'navy'], ['Dark blue', 'navy'], ['Light Blue', 'lightblue'], ['Royal blue', 'blue'], ['Black/White', 'black'], ['White/White', 'white'], ['Off-white', 'ivory'], ['Écru', 'ivory'],
    ['Heather Gray', 'grey'], ['Dark Grey', 'charcoal'], ['Washed black', 'black'], ['Mid wash', 'denim'], ['Bordeaux', 'burgundy'], ['Cognac', 'caramel'], ['Khaki', 'sand'], ['Army green', 'olive'], ['Forest green', 'green'],
    ['Dusty Rose', 'pink'], ['Rust', 'caramel'], ['Mustard', 'yellow'], ['Dark chocolate', 'brown'],
  ])('places %s', (shade, color) => expect(readShade(shade)).toBe(color));
  it('does not guess at made-up names', () => {
    expect(readShade('Fandango')).toBeNull();
    expect(readShade('Redwood Blackout')).toBeNull();
    expect(readShade(null)).toBeNull();
  });
});

describe('fabric', () => {
  it.each([
    ['Upper: 100% Calf Leather - Lining: 100% Cotton - Sole: 100% Rubber', 'Nappa leather and suede sneakers.', 'Leather and suede'],
    ['Upper: 100% Calf Leather - Lining: 100% Cotton - Sole: 100% Rubber', 'The Court sneakers in nappa leather and suede with a honey sole.', 'Leather and suede'],
    ['Shell: 80% wool, 20% polyamide. Lining: 100% viscose', null, 'Wool and nylon'], ['98% Cotton, 2% Elastane', null, 'Cotton'], ['100% merino wool', null, 'Merino wool'],
    [null, 'A shirt cut from crisp linen.', 'Linen'], [null, 'Looks great with denim. Free delivery.', ''], ['Vegan leather', null, 'Faux leather'], ['Body: 100% cotton; lining 100% polyester', null, 'Cotton'], [null, null, ''],
  ])('reads %s / %s', (material, description, expected) => expect(readFabric({ name: 'Piece', material, description })).toBe(expected));
  it('takes it from the name if that is all there is', () => expect(readFabric({ name: 'Suede loafers', material: null, description: null })).toBe('Suede'));
});

describe('suggestions', () => {
  it('fills in everything a full page gives', () => {
    const { fields, missing } = suggest(facts({
      name: 'Court sneakers', brand: 'Example Atelier', color: 'Blue Night', material: 'Upper: 100% Calf Leather', description: 'Nappa leather and suede sneakers.', price: { amount: 420, currency: 'USD' },
    }));
    expect(fields).toEqual({
      name: 'Court sneakers', brand: 'Example Atelier', category: 'shoes', type: 'Sneakers', color: 'navy', shade: 'Blue Night', fabric: 'Leather and suede', patterned: false,
      warmth: 2, formality: 2, amount: '420', currency: 'USD', link: 'https://shop.example.com/p',
    });
    expect(missing).toEqual([]);
  });
  it('leaves out and lists what the page does not say', () => {
    const { fields, missing } = suggest(facts({ name: 'Mystery thing', price: { amount: 12.5, currency: null } }));
    expect(fields).toEqual({ name: 'Mystery thing', amount: '12.50', link: 'https://shop.example.com/p' });
    expect(missing).toEqual(['brand', 'category', 'colour', 'fabric', 'currency']);
    expect(suggest(facts()).missing).toEqual(['name', 'brand', 'category', 'colour', 'fabric', 'price']);
  });
  it('estimates warmth and dress level from the kind of piece and its fabric', () => {
    const levels = (name: string, material: string | null = null) => { const { warmth, formality } = suggest(facts({ name, material })).fields; return [warmth, formality]; };
    expect(levels('Linen trousers', '100% linen')).toEqual([1, 2]);
    expect(levels('Merino T-shirt', '100% merino wool')).toEqual([2, 2]);
    expect(levels('Shearling boots')).toEqual([4, 3]);
    expect(levels('Chunky knit', '100% wool')).toEqual([5, 3]);
    expect(levels('Silk blouse', '100% silk')).toEqual([1, 5]);
  });
  it('notices patterns, uses a colour in the name, and shortens long names between words', () => {
    const { fields } = suggest(facts({ name: 'Striped cotton poplin shirt in black with a very long and winding product name' }));
    expect(fields).toMatchObject({ patterned: true, color: 'black' });
    expect(fields.name!.length).toBeLessThanOrEqual(60);
    expect('Striped cotton poplin shirt in black with a very long and winding product name'.startsWith(`${fields.name} `)).toBe(true);
    expect(fields.shade).toBeUndefined();
  });
});
