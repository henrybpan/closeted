import type { Bounds } from './pixels';

export type Corner = 'top left' | 'top right' | 'bottom left' | 'bottom right';
export const CORNERS: readonly Corner[] = ['top left', 'top right', 'bottom left', 'bottom right'];
const MIN_SIDE = 40;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Moves one corner of the crop, keeping it inside the picture and never smaller than a thumbnail. */
export function moveCorner(crop: Bounds, corner: Corner, dx: number, dy: number, width: number, height: number): Bounds {
  const [right, bottom] = [crop.x + crop.width, crop.y + crop.height];
  const left = corner.endsWith('left');
  const top = corner.startsWith('top');
  const x0 = left ? clamp(crop.x + dx, 0, right - MIN_SIDE) : crop.x;
  const x1 = left ? right : clamp(right + dx, crop.x + MIN_SIDE, width);
  const y0 = top ? clamp(crop.y + dy, 0, bottom - MIN_SIDE) : crop.y;
  const y1 = top ? bottom : clamp(bottom + dy, crop.y + MIN_SIDE, height);
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}
