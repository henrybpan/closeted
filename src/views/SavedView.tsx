import { Flatlay } from '../components/Garment';
import { resolvePieces } from '../domain/stylist';
import { count } from '../domain/text';
import { useApp } from '../state/app';
import { useNotify } from '../state/notify';
import { useWardrobe } from '../state/wardrobe';

export function SavedView() {
  const { items, looks, deleteLook, saveLook } = useWardrobe();
  const { builder, go } = useApp();
  const notify = useNotify();
  return (
    <>
      <h1 className="page-title" tabIndex={-1}>Saved</h1>
      {looks.length === 0 && (
        <div className="empty">
          <p>No saved looks yet. When an outfit works, save it and it will wait here.</p>
          <button type="button" className="button" onClick={() => go('outfits')}>Build an outfit</button>
        </div>
      )}
      <div className="saved">
        {looks.map((look) => {
          const present = Object.keys(resolvePieces(look.pieces, items)).length;
          const lost = Object.keys(look.pieces).length - present;
          return (
            <article key={look.id} aria-label={look.title}>
              <Flatlay pieces={look.pieces} items={items} />
              <h2>{look.title}</h2>
              {look.brief && <p className="meta">{look.brief}</p>}
              {lost > 0 && <p className="caveat">{count(lost, 'piece')} {lost === 1 ? 'is' : 'are'} no longer in your closet.</p>}
              <div className="actions">
                {present > 0 && <button type="button" className="text-button" onClick={() => { builder.openLook(look); go('outfits'); }}>Open in Outfits</button>}
                <button type="button" className="text-button" onClick={async () => {
                  if (await deleteLook(look.id)) notify('Look removed.', { label: 'Undo', run: () => void saveLook(look) });
                }}>Remove</button>
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
