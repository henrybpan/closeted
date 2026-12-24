import { describe, expect, it } from 'vitest';
import { contentBounds, cutBackground, dominantColor, padBounds, readBackground } from './pixels';

type RGB = [number, number, number];
function picture(w: number, h: number, bg: RGB, fg: RGB, box: [number, number, number, number]) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const inside = x >= box[0] && x < box[2] && y >= box[1] && y < box[3];
    data.set([...(inside ? fg : bg), 255], (y * w + x) * 4);
  }
  return { data, width: w, height: h };
}
const alpha = (p: { data: Uint8ClampedArray; width: number }, x: number, y: number) => p.data[(y * p.width + x) * 4 + 3];

describe('background cleanup', () => {
  const pic = picture(40, 40, [230, 228, 225], [86, 28, 39], [10, 8, 30, 34]);
  it('recognises a plain backdrop', () => {
    expect(readBackground(pic)).toMatchObject({ plain: true, color: [230, 228, 225] });
  });
  it('recognises a busy one', () => {
    const busy = { ...pic, data: pic.data.map((_, i) => (i % 4 === 3 ? 255 : (i * 7919) % 256)) };
    expect(readBackground(busy).plain).toBe(false);
  });
  it('clears the backdrop and leaves the garment, without touching the input', () => {
    const before = pic.data.slice();
    const cut = cutBackground(pic, 30);
    expect(cut.removed).toBeCloseTo((1600 - 520) / 1600, 1);
    expect(alpha(cut, 0, 0)).toBe(0);
    expect(alpha(cut, 20, 20)).toBe(255);
    expect(pic.data).toEqual(before);
  });
  it('keeps backdrop-coloured areas enclosed by the garment', () => {
    const data = pic.data.slice();
    data.set([230, 228, 225, 255], (20 * 40 + 20) * 4);
    expect(alpha(cutBackground({ ...pic, data }, 30), 20, 20)).toBe(255);
  });
  it('finds the garment bounds and pads them inside the frame', () => {
    const cut = cutBackground(pic, 30);
    expect(contentBounds(cut)).toEqual({ x: 10, y: 8, width: 20, height: 26 });
    expect(padBounds({ x: 1, y: 0, width: 39, height: 20 }, 4, 40, 40)).toEqual({ x: 0, y: 0, width: 40, height: 24 });
  });
  it('returns no bounds for an empty picture', () => {
    expect(contentBounds({ ...pic, data: new Uint8ClampedArray(6400) })).toBeNull();
  });
  it('names the main colour of the garment', () => {
    expect(dominantColor(cutBackground(pic, 30))).toBe('burgundy');
    expect(dominantColor(cutBackground(picture(40, 40, [255, 255, 255], [32, 39, 63], [5, 5, 35, 35]), 30))).toBe('navy');
    expect(dominantColor({ ...pic, data: new Uint8ClampedArray(6400) })).toBeNull();
  });
});
