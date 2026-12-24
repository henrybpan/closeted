import { useState } from 'react';
import { siteOf } from '../../shared/productLink.js';
import { CATEGORY_LABEL, FORMALITY_LABEL, slotOf, WARMTH_LABEL } from '../domain/catalog';
import { colorInfo } from '../domain/color';
import { formatPrice, safeLink } from '../domain/draft';
import { harmony } from '../domain/harmony';
import { count, joinList } from '../domain/text';
import type { Item, Pieces } from '../domain/types';
import { useApp } from '../state/app';
import { useNotify } from '../state/notify';
import { useWardrobe } from '../state/wardrobe';
import { Dialog } from './Dialog';
import { Garment } from './Garment';

const PAIRINGS = 4;

/** Best colour and dress-level matches from other parts of the closet, one per kind of garment first. */
function pairsWith(item: Item, items: readonly Item[]): Item[] {
  const ranked = items
    .filter((i) => slotOf(i) !== slotOf(item) && i.category !== 'accessories')
    .filter((i) => !(item.category === 'dresses' && (i.category === 'tops' || i.category === 'bottoms')))
    .map((i) => ({ i, score: harmony([item, i]) - Math.abs(item.formality - i.formality) * 6 - Math.abs(item.warmth - i.warmth) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ i }) => i);
  const firsts = ranked.filter((i, n) => ranked.findIndex((o) => o.category === i.category) === n);
  return [...firsts, ...ranked.filter((i) => !firsts.includes(i))].slice(0, PAIRINGS);
}

export function ItemDialog({ item }: { item: Item }) {
  const { items, looks, trips, prefs, deleteItem, putBack } = useWardrobe();
  const { builder, openPanel, go } = useApp();
  const notify = useNotify();
  const [confirming, setConfirming] = useState(false);
  const uses = (pieces: Pieces) => Object.values(pieces).includes(item.id);
  const usedIn = [
    ...(looks.some((l) => uses(l.pieces)) ? [count(looks.filter((l) => uses(l.pieces)).length, 'saved look')] : []),
    ...(trips.some((t) => t.entries.some((e) => uses(e.pieces))) ? [count(trips.filter((t) => t.entries.some((e) => uses(e.pieces))).length, 'trip')] : []),
  ];
  const pairs = pairsWith(item, items);

  const link = safeLink(item.link);

  const facts: [string, string][] = [
    ...(item.brand ? [['Brand', item.brand] as [string, string]] : []),
    ['Colour', `${colorInfo(item.color).label}${item.shade ? ` (${item.shade})` : ''}${item.patterned ? ', patterned' : ''}`],
    ['Type', item.type],
    ['Fabric', item.fabric || 'Not noted'],
    ['Warmth', WARMTH_LABEL[item.warmth]],
    ['Dress level', FORMALITY_LABEL[item.formality]],
    ...(item.price ? [['Price', formatPrice(item.price)] as [string, string]] : []),
  ];

  const remove = async () => {
    if (!(await deleteItem(item.id))) return;
    openPanel(null);
    notify(`${item.name} deleted.`, { label: 'Undo', run: () => void putBack([item]) });
  };

  return (
    <Dialog title={item.name} onClose={() => openPanel(null)}>
      <div className="detail">
        <div className="detail-photo"><Garment item={item} eager /></div>
        <div className="detail-facts">
          <p className="meta">{CATEGORY_LABEL[item.category]}{item.source === 'sample' ? ', sample piece' : ''}</p>
          <dl>{facts.map(([term, value]) => <div key={term}><dt>{term}</dt><dd>{value}</dd></div>)}</dl>
          {link && <p className="detail-link"><a className="text-button" href={link} target="_blank" rel="noopener noreferrer">View at {siteOf(link)}<span className="visually-hidden"> (opens in a new tab)</span></a></p>}
          {item.notes && <p className="detail-notes">{item.notes}</p>}
          {confirming ? (
            <div className="confirm" role="alert">
              <p>{usedIn.length ? `This piece is in ${joinList(usedIn)}. It will drop out of ${usedIn.length > 1 || !usedIn[0]?.startsWith('1 ') ? 'them' : 'it'}.` : 'Delete this from your closet?'}</p>
              <div className="actions">
                <button type="button" className="button" onClick={remove}>Delete this piece</button>
                <button type="button" className="text-button" onClick={() => setConfirming(false)}>Keep it</button>
              </div>
            </div>
          ) : (
            <div className="actions">
              <button type="button" className="button" onClick={() => { builder.styleItem(item, prefs.unit); openPanel(null); go('outfits'); }}>Style this piece</button>
              <button type="button" className="text-button" onClick={() => openPanel({ kind: 'edit', id: item.id })}>Edit</button>
              <button type="button" className="text-button" onClick={() => setConfirming(true)}>Delete</button>
            </div>
          )}
          {pairs.length > 0 && (
            <section className="pairs">
              <h3>Goes well with</h3>
              <div>
                {pairs.map((other) => (
                  <button key={other.id} type="button" aria-label={other.name} title={other.name} onClick={() => { setConfirming(false); openPanel({ kind: 'view', id: other.id }); }}>
                    <Garment item={other} alt="" eager />
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </Dialog>
  );
}
