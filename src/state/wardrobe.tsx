import { createContext, use, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { SAMPLE_ITEMS } from '../domain/samples';
import type { Item, Look, Prefs, Trip } from '../domain/types';
import { releaseImage } from '../lib/imageUrl';
import { useNotify } from './notify';
import { DEFAULT_PREFS, openRepository, storageMessage, type Change, type Data, type Repository } from './repository';

export interface Wardrobe extends Data {
  ready: boolean;
  persistent: boolean;
  /** Each action resolves to false, after telling the wearer, if it could not be saved. */
  saveItem(item: Item): Promise<boolean>;
  deleteItem(id: string): Promise<boolean>;
  removeSamples(): Promise<boolean>;
  restoreSamples(): Promise<boolean>;
  putBack(items: readonly Item[]): Promise<boolean>;
  saveLook(look: Look): Promise<boolean>;
  deleteLook(id: string): Promise<boolean>;
  saveTrip(trip: Trip): Promise<boolean>;
  updateTrip(id: string, change: (trip: Trip) => Trip): Promise<boolean>;
  deleteTrip(id: string): Promise<boolean>;
  setPrefs(change: Partial<Prefs>): Promise<boolean>;
}

const EMPTY: Data = { items: [], looks: [], trips: [], prefs: DEFAULT_PREFS };
const WardrobeContext = createContext<Wardrobe | null>(null);

export function useWardrobe(): Wardrobe {
  const value = use(WardrobeContext);
  if (!value) throw new Error('useWardrobe needs a WardrobeProvider above it');
  return value;
}

const upsert = <T extends { id: string }>(list: readonly T[], record: T, atStart = false): T[] =>
  list.some((r) => r.id === record.id) ? list.map((r) => (r.id === record.id ? record : r))
    : atStart ? [record, ...list] : [...list, record];
const without = <T extends { id: string }>(list: readonly T[], ids: readonly string[]): T[] => list.filter((r) => !ids.includes(r.id));

const CHANNEL = 'pegrail-changes';

type Step = (data: Data) => { next: Data; changes: Change[] } | null;

export function WardrobeProvider({ children, open = openRepository }: { children: ReactNode; open?: () => Promise<Repository> }) {
  const notify = useNotify();
  const [data, setData] = useState<Data>(EMPTY);
  const [repository, setRepository] = useState<Repository | null>(null);
  const latest = useRef<Data>(EMPTY);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const channel = useRef<BroadcastChannel | null>(null);

  const show = (next: Data) => {
    const kept = new Set(next.items.map((i) => i.image));
    latest.current.items.filter((i) => !kept.has(i.image)).forEach((i) => releaseImage(i.image));
    latest.current = next;
    setData(next);
  };

  useEffect(() => {
    let active = true;
    const start = async () => {
      const repo = await open();
      const loaded = await repo.load();
      const seeded: Data = loaded.prefs.samplesSeeded ? loaded
        : { ...loaded, items: [...SAMPLE_ITEMS, ...loaded.items], prefs: { ...loaded.prefs, samplesSeeded: true } };
      if (seeded !== loaded) {
        await repo.apply([{ store: 'items', put: SAMPLE_ITEMS }, { store: 'prefs', put: [{ id: 'prefs', ...seeded.prefs }] }]);
      }
      if (!active) return;
      show(seeded);
      setRepository(repo);
      if (repo.persistent && typeof BroadcastChannel !== 'undefined') {
        channel.current = new BroadcastChannel(CHANNEL);
        // Another tab saved something: read it back so this tab never works from an old copy.
        channel.current.onmessage = () => {
          queue.current = queue.current.then(() => repo.load()).then((fresh) => { if (active) show(fresh); }).catch(console.error);
        };
      }
    };
    start().catch((error: unknown) => {
      console.error('Could not open the closet', error);
      if (active) notify('Your closet could not be opened. Reload the page to try again.');
    });
    return () => {
      active = false;
      channel.current?.close();
      channel.current = null;
    };
    // The provider opens its storage once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const value = useMemo<Wardrobe>(() => {
    /** Changes run one at a time, each from the result of the last, so quick clicks cannot overwrite each other. */
    const run = (step: Step): Promise<boolean> => {
      const job = queue.current.then(async () => {
        if (!repository) return false;
        const result = step(latest.current);
        if (!result) return false;
        await repository.apply(result.changes);
        show(result.next);
        channel.current?.postMessage('changed');
        return true;
      }).catch((error: unknown) => {
        console.error('Could not save', error);
        notify(storageMessage(error));
        return false;
      });
      queue.current = job;
      return job;
    };

    const putBack = (items: readonly Item[]) => run((d) => ({
      next: { ...d, items: [...without(d.items, items.map((i) => i.id)), ...items].sort((a, b) => a.createdAt - b.createdAt) },
      changes: [{ store: 'items', put: items }],
    }));

    return {
      ...data,
      ready: repository !== null,
      persistent: repository?.persistent ?? true,
      saveItem: (item) => {
        if (item.source === 'personal') void navigator.storage?.persist?.().catch(() => false);
        return run((d) => ({ next: { ...d, items: upsert(d.items, item) }, changes: [{ store: 'items', put: [item] }] }));
      },
      deleteItem: (id) => run((d) => ({ next: { ...d, items: without(d.items, [id]) }, changes: [{ store: 'items', remove: [id] }] })),
      removeSamples: () => run((d) => {
        const ids = d.items.filter((i) => i.source === 'sample').map((i) => i.id);
        return { next: { ...d, items: without(d.items, ids) }, changes: [{ store: 'items', remove: ids }] };
      }),
      restoreSamples: () => putBack(SAMPLE_ITEMS.filter((s) => !latest.current.items.some((i) => i.id === s.id))),
      putBack,
      saveLook: (look) => run((d) => ({ next: { ...d, looks: upsert(d.looks, look, true) }, changes: [{ store: 'looks', put: [look] }] })),
      deleteLook: (id) => run((d) => ({ next: { ...d, looks: without(d.looks, [id]) }, changes: [{ store: 'looks', remove: [id] }] })),
      saveTrip: (trip) => run((d) => ({ next: { ...d, trips: upsert(d.trips, trip, true) }, changes: [{ store: 'trips', put: [trip] }] })),
      updateTrip: (id, change) => run((d) => {
        const trip = d.trips.find((t) => t.id === id);
        if (!trip) return null;
        const next = change(trip);
        return { next: { ...d, trips: upsert(d.trips, next) }, changes: [{ store: 'trips', put: [next] }] };
      }),
      deleteTrip: (id) => run((d) => ({ next: { ...d, trips: without(d.trips, [id]) }, changes: [{ store: 'trips', remove: [id] }] })),
      setPrefs: (change) => run((d) => {
        const prefs = { ...d.prefs, ...change };
        return { next: { ...d, prefs }, changes: [{ store: 'prefs', put: [{ id: 'prefs', ...prefs }] }] };
      }),
    };
  }, [data, repository, notify]);

  return <WardrobeContext value={value}>{children}</WardrobeContext>;
}
