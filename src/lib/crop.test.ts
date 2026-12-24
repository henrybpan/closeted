import { describe, expect, it } from 'vitest';
import { moveCorner } from './crop';

const crop = { x: 100, y: 100, width: 200, height: 200 };
describe('moveCorner', () => {
  it('moves only the two edges that meet at the corner', () => {
    expect(moveCorner(crop, 'top left', 10, 20, 500, 500)).toEqual({ x: 110, y: 120, width: 190, height: 180 });
    expect(moveCorner(crop, 'bottom right', 10, 20, 500, 500)).toEqual({ x: 100, y: 100, width: 210, height: 220 });
  });
  it('stops at the picture edge and at a minimum size', () => {
    expect(moveCorner(crop, 'top right', 999, -999, 500, 500)).toEqual({ x: 100, y: 0, width: 400, height: 300 });
    expect(moveCorner(crop, 'bottom left', 999, -999, 500, 500)).toEqual({ x: 260, y: 100, width: 40, height: 40 });
  });
});
