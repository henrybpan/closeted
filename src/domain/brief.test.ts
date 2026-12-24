import { describe, expect, it } from 'vitest';
import { parseBrief } from './brief';
import { SAMPLE_ITEMS } from './samples';

const parse = (t: string, unit: 'F' | 'C' = 'F') => parseBrief(t, { unit, items: SAMPLE_ITEMS });

describe('parseBrief', () => {
  it('reads the occasion and temperature from the example', () => {
    const b = parse('dinner tonight, 60 degrees outside');
    expect(b).toMatchObject({ occasion: 'dinner', tempF: 60, tempGiven: true, rain: false, evening: true });
    expect(b.formality).toBe(3);
  });
  it.each([
    ['walk, 15C', 59], ['walk 15 °C', 59], ['mid 60s', 65], ['low 40s and dry', 42], ['high of 82F', 82],
    ['50-60 degrees', 55], ['between 50 and 70 degrees', 60], ['-5 celsius', 23], ['in the 70s', 75],
    ['freezing', 28], ['chilly brunch', 50], ['summer party', 80], ['lunch at 72°', 72],
  ])('reads %s', (text, temp) => {
    expect(parse(text).tempF).toBe(temp);
  });
  it('uses the chosen unit only when the text does not say', () => {
    expect(parse('20 degrees', 'C').tempF).toBe(68);
    expect(parse('20 degrees', 'F').tempF).toBe(20);
    expect(parse('68F', 'C').tempF).toBe(68);
  });
  it('does not mistake other numbers for weather', () => {
    const b = parse('dinner at 8 for 12 people');
    expect(b.tempGiven).toBe(false);
    expect(b.tempF).toBe(65);
  });
  it('handles rain and snow, and their absence', () => {
    expect(parse('office, rainy').rain).toBe(true);
    expect(parse('office, no rain').rain).toBe(false);
    expect(parse('it will not rain').rain).toBe(false);
    expect(parse('snowy walk')).toMatchObject({ snow: true, tempF: 28 });
  });
  it('matches whole words and prefers the most specific occasion', () => {
    expect(parse('workout').occasion).toBe('sport');
    expect(parse('black tie gala').formality).toBe(5);
    expect(parse('working lunch with a client').occasion).toBe('work');
    expect(parse('').occasion).toBe('everyday');
  });
  it('shifts formality with casual and smart', () => {
    expect(parse('casual dinner').formality).toBe(2);
    expect(parse('fancy dinner').formality).toBe(4);
    expect(parse('smart casual dinner').formality).toBe(3);
  });
  it('honours pieces the wearer asks for or rules out', () => {
    const b = parse('dinner with my trench, no jeans');
    expect(b.wantIds).toEqual(['sample-trench-coat']);
    expect(b.avoidIds).toEqual(['sample-blue-jeans', 'sample-black-jeans']);
    expect(parse('drinks without black').avoidIds).toContain('sample-leather-bomber');
    expect(parse('wearing the suede loafers').wantIds).toEqual(['sample-suede-loafers']);
  });
  it('does not treat company as clothing', () => {
    expect(parse('dinner with the family')).toMatchObject({ wantIds: [], avoidIds: [] });
  });
  it('lists what it understood', () => {
    expect(parse('dinner tonight, 60 degrees, rain, no jeans').understood).toEqual(
      ['Dinner', 'Smart casual', '60°F', 'Rain', 'No jeans']);
    expect(parse('dinner, 15C', 'C').understood).toContain('15°C');
  });
});
