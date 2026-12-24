import { useDeferredValue, useState, type CSSProperties } from 'react';
import { ConfirmDialog } from '../components/Dialog';
import { Garment } from '../components/Garment';
import { CATEGORIES, FORMALITY_LABEL, LEVELS } from '../domain/catalog';
import { COLORS, type ColorId } from '../domain/color';
import { countByCategory, filterItems, groupItems, NO_FILTERS, packRows, type Filters } from '../domain/filter';
import { SAMPLE_ITEMS } from '../domain/samples';
import { count } from '../domain/text';
import type { Item, Level } from '../domain/types';
import { useApp } from '../state/app';
import { useNotify } from '../state/notify';
import { useWardrobe } from '../state/wardrobe';

const COLUMNS = 5;

function Card({ item, eager }: { item: Item; eager: boolean }) {
  const { openPanel } = useApp();
  return (
    <li className="card">
      <button type="button" aria-label={item.name} onClick={() => openPanel({ kind: 'view', id: item.id })}>
        <span className="card-photo"><Garment item={item} alt="" eager={eager} /></span>
        <span className="card-name">{item.name}</span>
        <span className="card-meta">{item.fabric || item.type}</span>
      </button>
    </li>
  );
}

function SampleNote({ samples }: { samples: Item[] }) {
  const { removeSamples, putBack } = useWardrobe();
  const notify = useNotify();
  const [asking, setAsking] = useState(false);
  const remove = async () => {
    setAsking(false);
    if (await removeSamples()) notify('Samples removed.', { label: 'Undo', run: () => void putBack(samples) });
  };
  return (
    <p className="sample-note">
      {count(samples.length, 'sample piece')} to try things with.{' '}
      <button type="button" className="text-button" onClick={() => setAsking(true)}>Remove samples</button>
      {asking && (
        <ConfirmDialog title="Remove the samples?" confirm={`Remove ${count(samples.length, 'sample')}`} onConfirm={remove} onCancel={() => setAsking(false)}>
          Only the sample pieces go. Anything you added stays, and you can bring the samples back later.
        </ConfirmDialog>
      )}
    </p>
  );
}

function EmptyCloset() {
  const { restoreSamples } = useWardrobe();
  const { openPanel } = useApp();
  return (
    <div className="empty">
      <h2>Your closet is empty</h2>
      <p>Photograph something you wear every week, or paste a link from a shop. Outfits start with two or three pieces.</p>
      <div className="actions">
        <button type="button" className="button" onClick={() => openPanel({ kind: 'new' })}>Add your first piece</button>
        <button type="button" className="text-button" onClick={() => void restoreSamples()}>Use the sample closet</button>
      </div>
    </div>
  );
}

export function ClosetView() {
  const { items, restoreSamples } = useWardrobe();
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const query = useDeferredValue(filters.query);
  const set = (change: Partial<Filters>) => setFilters((f) => ({ ...f, ...change }));

  const samples = items.filter((i) => i.source === 'sample');
  const samplesMissing = SAMPLE_ITEMS.some((s) => !items.some((i) => i.id === s.id));
  // Counts follow the search and other filters, so each number is what a click will show.
  const inOtherFilters = filterItems(items, { ...filters, query, category: 'all' });
  const counts = countByCategory(inOtherFilters);
  const owned = countByCategory(items);
  const shown = filterItems(inOtherFilters, { ...NO_FILTERS, category: filters.category });
  const rows = packRows(groupItems(shown), COLUMNS);
  const colors = COLORS.filter((c) => items.some((i) => i.color === c.id));

  if (items.length === 0) return <><h1 className="page-title" tabIndex={-1}>Closet</h1><EmptyCloset /></>;

  return (
    <>
      <header className="closet-head">
        <h1 className="page-title" tabIndex={-1}>Closet</h1>
        <search className="closet-search">
          <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" /><path d="M12.7 12.7L17 17" /></svg>
          <input type="search" aria-label="Search your closet" placeholder="Search by name, fabric or colour" value={filters.query} onChange={(e) => set({ query: e.target.value })} />
        </search>
      </header>
      <div className="closet-filters">
        <div className="categories" role="group" aria-label="Category">
          <button type="button" aria-pressed={filters.category === 'all'} onClick={() => set({ category: 'all' })}>All <span>{inOtherFilters.length}</span></button>
          {CATEGORIES.filter((c) => owned[c.id] > 0).map((c) => (
            <button key={c.id} type="button" aria-pressed={filters.category === c.id} onClick={() => set({ category: c.id })}>{c.label} <span>{counts[c.id]}</span></button>
          ))}
        </div>
        <div className="refine">
          <select aria-label="Colour" value={filters.color} onChange={(e) => set({ color: e.target.value as ColorId | 'all' })}>
            <option value="all">Any colour</option>
            {colors.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
          <select aria-label="Dress level" value={filters.formality} onChange={(e) => set({ formality: e.target.value === 'all' ? 'all' : Number(e.target.value) as Level })}>
            <option value="all">Any dress level</option>
            {LEVELS.map((l) => <option key={l} value={l}>{FORMALITY_LABEL[l]}</option>)}
          </select>
        </div>
      </div>

      <p className="visually-hidden" role="status">{count(shown.length, 'piece')} shown</p>
      {shown.length === 0 && (
        <div className="empty">
          <p>Nothing matches{filters.query.trim() ? ` "${filters.query.trim()}"` : ' those filters'}.</p>
          <button type="button" className="text-button" onClick={() => setFilters(NO_FILTERS)}>Clear filters</button>
        </div>
      )}
      {rows.map((row, r) => (
        <div className="rail-row" key={row[0]?.id}>
          {row.map((group) => (
            <section key={group.id} aria-labelledby={`group-${group.id}`} style={{ '--span': row.length > 1 ? group.items.length : COLUMNS } as CSSProperties}>
              <h2 id={`group-${group.id}`}>{group.label}<span aria-hidden="true">{group.items.length}</span></h2>
              <ul className="rail">{group.items.map((item) => <Card key={item.id} item={item} eager={r === 0} />)}</ul>
            </section>
          ))}
        </div>
      ))}

      <footer className="closet-foot">
        {samples.length > 0 && <SampleNote samples={samples} />}
        {samplesMissing && <button type="button" className="text-button" onClick={() => void restoreSamples()}>Bring back samples</button>}
      </footer>
    </>
  );
}
