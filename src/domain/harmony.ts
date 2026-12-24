import { colorInfo, type ColorId } from './color';
import type { Item } from './types';

const EARTHY: ReadonlySet<ColorId> = new Set(['olive', 'burgundy', 'teal', 'caramel', 'brown', 'green', 'orange', 'yellow']);
const FRIENDS: ReadonlySet<string> = new Set([
  'burgundy|lightblue', 'lightblue|olive', 'brown|lightblue', 'caramel|lightblue', 'blue|caramel',
  'burgundy|pink', 'lightblue|pink', 'green|lightblue', 'lightblue|teal', 'blue|brown',
]);
const isEarthy = (id: ColorId) => EARTHY.has(id);

/** How well two colours sit together: positive is easy, negative clashes. */
export function pairScore(a: ColorId, b: ColorId): number {
  if (a === b) return a === 'black' || a === 'charcoal' || a === 'white' ? 0 : -5;
  const key = [a, b].sort().join('|');
  if (key === 'black|navy' || key === 'black|brown') return -4;
  const [x, y] = [colorInfo(a).neutral, colorInfo(b).neutral];
  if (x && y) return 3;
  if (x || y) return 4;
  if (FRIENDS.has(key) || (isEarthy(a) && isEarthy(b))) return 4;
  return -8;
}

const isDenim = (item: Item) => /denim/i.test(item.fabric);

/** Colour, pattern and texture fit across everything worn together. */
export function harmony(pieces: readonly Item[]): number {
  const pairs = (pieces.length * (pieces.length - 1)) / 2;
  if (pairs === 0) return 0;
  let color = 0;
  let texture = 0;
  for (let i = 0; i < pieces.length; i++) {
    for (let j = i + 1; j < pieces.length; j++) {
      const a = pieces[i]!;
      const b = pieces[j]!;
      color += pairScore(a.color, b.color);
      if (a.patterned && b.patterned) texture -= 10;
      if (isDenim(a) && isDenim(b)) texture -= 12;
    }
  }
  // Averaged, so a look is not rewarded just for having more pieces.
  return (color / pairs) * 5 + texture;
}
