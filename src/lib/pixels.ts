import { COLORS, type ColorId } from '../domain/color';

/** Same shape as ImageData, so the maths can be tested without a canvas. */
export interface Pixels { data: Uint8ClampedArray; width: number; height: number }
export interface Bounds { x: number; y: number; width: number; height: number }
type RGB = [number, number, number];

const distance = (d: Uint8ClampedArray, i: number, [r, g, b]: RGB) => Math.hypot(d[i]! - r, d[i + 1]! - g, d[i + 2]! - b);

function borderIndexes({ width, height }: Pixels): number[] {
  const out: number[] = [];
  for (let x = 0; x < width; x++) out.push(x, (height - 1) * width + x);
  for (let y = 1; y < height - 1; y++) out.push(y * width, y * width + width - 1);
  return out;
}

const PLAIN_TOLERANCE = 34;
const PLAIN_SHARE = 0.75;

/** The typical edge colour, and whether enough of the edge matches it to call the backdrop plain. */
export function readBackground(picture: Pixels): { color: RGB; plain: boolean } {
  const edge = borderIndexes(picture).map((p) => p * 4);
  const median = (channel: number) => {
    const values = edge.map((i) => picture.data[i + channel]!).sort((a, b) => a - b);
    return values[Math.floor(values.length / 2)] ?? 255;
  };
  const color: RGB = [median(0), median(1), median(2)];
  const matching = edge.filter((i) => distance(picture.data, i, color) <= PLAIN_TOLERANCE).length;
  return { color, plain: matching / Math.max(1, edge.length) >= PLAIN_SHARE };
}

/** Clears backdrop-coloured pixels connected to the edge. Matching areas inside the garment stay. */
export function cutBackground(picture: Pixels, tolerance: number): Pixels & { removed: number } {
  const { width, height } = picture;
  const data = picture.data.slice();
  const { color } = readBackground(picture);
  const cleared = new Uint8Array(width * height);
  const stack: number[] = [];
  const visit = (p: number) => {
    if (cleared[p] || distance(picture.data, p * 4, color) > tolerance) return;
    cleared[p] = 1;
    stack.push(p);
  };
  borderIndexes(picture).forEach(visit);
  while (stack.length) {
    const p = stack.pop()!;
    const x = p % width;
    if (x > 0) visit(p - 1);
    if (x < width - 1) visit(p + 1);
    if (p >= width) visit(p - width);
    if (p < width * (height - 1)) visit(p + width);
  }

  let removed = 0;
  for (let p = 0; p < cleared.length; p++) {
    if (cleared[p]) {
      data[p * 4 + 3] = 0;
      removed += 1;
      continue;
    }
    const x = p % width;
    const touches = (x > 0 && cleared[p - 1]) || (x < width - 1 && cleared[p + 1]) || cleared[p - width] || cleared[p + width];
    if (!touches) continue;
    // Feather the outline: the closer an edge pixel is to the backdrop colour, the fainter it gets.
    const beyond = (distance(picture.data, p * 4, color) - tolerance) / Math.max(1, tolerance);
    data[p * 4 + 3] = Math.round(255 * Math.min(1, 0.35 + beyond));
  }
  return { data, width, height, removed: removed / Math.max(1, width * height) };
}

export function contentBounds({ data, width, height }: Pixels): Bounds | null {
  let [x0, y0, x1, y1] = [width, height, -1, -1];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3]! < 24) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

export function padBounds(b: Bounds, pad: number, width: number, height: number): Bounds {
  const x = Math.max(0, b.x - pad);
  const y = Math.max(0, b.y - pad);
  return { x, y, width: Math.min(width, b.x + b.width + pad) - x, height: Math.min(height, b.y + b.height + pad) - y };
}

function toLab([r, g, b]: RGB): RGB {
  const lin = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as RGB;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * lin[0] + 0.3576 * lin[1] + 0.1805 * lin[2]) / 0.95047);
  const y = f(0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]);
  const z = f((0.0193 * lin[0] + 0.1192 * lin[1] + 0.9505 * lin[2]) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

const hexToRgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;
const NAMED = COLORS.map((c) => ({ id: c.id, lab: toLab(hexToRgb(c.hex)) }));

/** The palette colour that covers most of the visible pixels. */
export function dominantColor({ data }: Pixels): ColorId | null {
  const votes = new Map<ColorId, number>();
  const step = Math.max(1, Math.floor(data.length / 4 / 6000)) * 4;
  for (let i = 0; i < data.length; i += step) {
    if (data[i + 3]! < 200) continue;
    const lab = toLab([data[i]!, data[i + 1]!, data[i + 2]!]);
    const gap = (other: RGB) => Math.hypot(lab[0] - other[0], lab[1] - other[1], lab[2] - other[2]);
    const nearest = NAMED.reduce((best, c) => (gap(c.lab) < gap(best.lab) ? c : best));
    votes.set(nearest.id, (votes.get(nearest.id) ?? 0) + 1);
  }
  return [...votes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}
