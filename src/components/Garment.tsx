import { useState } from 'react';
import type { Item, Pieces } from '../domain/types';
import { resolvePieces } from '../domain/stylist';
import { imageUrl } from '../lib/imageUrl';

/** A garment photo. Sample photos share one frame with wide margins, so small pieces may be shown closer (is-framed).  Pass alt="" where the name is already written beside it. */
export function Garment({ item, alt = item.name, eager = false }: { item: Item; alt?: string; eager?: boolean }) {
  const src = imageUrl(item.image);
  const [failed, setFailed] = useState<string | null>(null);
  if (failed === src) return <span className="garment garment-missing">Photo unavailable</span>;
  return (
    <img
      className={item.image.kind === 'url' ? 'garment is-framed' : 'garment'} src={src} alt={alt} draggable={false} decoding="async"
      loading={eager ? 'eager' : 'lazy'} onError={() => setFailed(src)}
    />
  );
}

/** Splits a look into the two columns it is laid out in. */
export function columnsOf<T>(o: Partial<Record<'outer' | 'layer' | 'top' | 'dress' | 'bottom' | 'shoes' | 'accessory', T>>): [T[], T[]] {
  const main = [o.outer, o.layer, o.dress, o.top].filter((i) => i !== undefined);
  const [lead, ...others] = main;
  const left = [lead, o.bottom].filter((i) => i !== undefined);
  const right = [...others, o.shoes, o.accessory].filter((i) => i !== undefined);
  return [left, right];
}

/** A small, still picture of a look. */
export function Flatlay({ pieces, items, decorative = false }: { pieces: Pieces; items: readonly Item[]; decorative?: boolean }) {
  const columns = columnsOf(resolvePieces(pieces, items));
  if (columns[0].length === 0) return <p className="flatlay-empty">Nothing to wear here yet</p>;
  return (
    <div className="flatlay">
      {columns.map((column, i) => (
        <div key={i}>{column.map((item) => (
          <div key={item.id} className={`flatlay-piece is-${item.category}`}><Garment item={item} alt={decorative ? '' : item.name} /></div>
        ))}</div>
      ))}
    </div>
  );
}
