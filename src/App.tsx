import { startTransition, useEffect, useOptimistic, useRef, useState } from 'react';
import { ItemDialog } from './components/ItemDialog';
import { ItemEditor } from './components/ItemEditor';
import { Mark } from './components/Mark';
import type { TempUnit } from './domain/types';
import { AppActionsProvider, type Panel } from './state/app';
import { useBuilder } from './state/builder';
import { NotifyProvider } from './state/notify';
import type { Repository } from './state/repository';
import { goTo, ROUTE_LABEL, ROUTES, useRoute, type Route } from './state/route';
import { useWardrobe, WardrobeProvider } from './state/wardrobe';
import { ClosetView } from './views/ClosetView';
import { GapsView } from './views/GapsView';
import { OutfitsView } from './views/OutfitsView';
import { PackingView } from './views/PackingView';
import { SavedView } from './views/SavedView';

const VIEWS: Record<Route, () => React.JSX.Element> = {
  closet: ClosetView, outfits: OutfitsView, saved: SavedView, packing: PackingView, gaps: GapsView,
};
const UNITS: readonly TempUnit[] = ['F', 'C'];

function UnitSwitch() {
  const { prefs, setPrefs } = useWardrobe();
  const [unit, showUnit] = useOptimistic(prefs.unit);
  const choose = (next: TempUnit) => startTransition(async () => {
    showUnit(next);
    await setPrefs({ unit: next });
  });
  return (
    <fieldset className="units">
      <legend className="visually-hidden">Temperature unit</legend>
      {UNITS.map((u) => (
        <label key={u}>
          <input type="radio" name="unit" checked={unit === u} onChange={() => choose(u)} />
          <span>°{u}</span>
        </label>
      ))}
    </fieldset>
  );
}

function Shell() {
  const wardrobe = useWardrobe();
  const route = useRoute();
  const [panel, setPanel] = useState<Panel>(null);
  const builder = useBuilder(wardrobe.items);
  const main = useRef<HTMLElement>(null);
  const firstRoute = useRef(route);

  useEffect(() => {
    document.title = `${ROUTE_LABEL[route]} | Pegrail`;
    if (firstRoute.current === route) return;
    firstRoute.current = route;
    window.scrollTo(0, 0);
    main.current?.querySelector('h1')?.focus({ preventScroll: true });
  }, [route]);

  const View = VIEWS[route];
  const item = panel && panel.kind !== 'new' ? wardrobe.items.find((i) => i.id === panel.id) : undefined;

  return (
    <AppActionsProvider value={{ builder, openPanel: setPanel, go: goTo }}>
      <header className="top">
        <a className="wordmark" href="#/closet" aria-label="Pegrail, go to your closet"><Mark />Pegrail</a>
        <nav aria-label="Main">
          {ROUTES.map((r) => <a key={r} href={`#/${r}`} aria-current={r === route ? 'page' : undefined}>{ROUTE_LABEL[r]}</a>)}
        </nav>
        <button type="button" className="button" disabled={!wardrobe.ready} onClick={() => setPanel({ kind: 'new' })}>Add a piece</button>
      </header>
      {!wardrobe.persistent && <p className="storage-warning" role="status">This browser is blocking storage, so changes will be gone when you close this tab.</p>}
      <main ref={main}>{wardrobe.ready ? <View /> : <p className="visually-hidden" role="status">Opening your closet</p>}</main>
      {wardrobe.ready && (
        <footer className="foot">
          <p>Your closet and photos stay in this browser, and clearing site data erases them. If you import from a link, only that product link is sent.</p>
          <UnitSwitch />
        </footer>
      )}
      {panel?.kind === 'new' && <ItemEditor onDone={() => setPanel(null)} onCancel={() => setPanel(null)} />}
      {panel?.kind === 'edit' && item && <ItemEditor key={item.id} item={item} onDone={() => setPanel(null)} onCancel={() => setPanel({ kind: 'view', id: item.id })} />}
      {panel?.kind === 'view' && item && <ItemDialog key={item.id} item={item} />}
    </AppActionsProvider>
  );
}

export function App({ open }: { open?: () => Promise<Repository> }) {
  return (
    <NotifyProvider>
      <WardrobeProvider open={open}><Shell /></WardrobeProvider>
    </NotifyProvider>
  );
}
