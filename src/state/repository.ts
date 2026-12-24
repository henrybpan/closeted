import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { CATEGORIES } from '../domain/catalog';
import { isColorId } from '../domain/color';
import type { Item, Look, Prefs, TempUnit, Trip } from '../domain/types';

export interface Data { items: Item[]; looks: Look[]; trips: Trip[]; prefs: Prefs }
type PrefsRecord = Prefs & { id: 'prefs' };
interface Records { items: Item; looks: Look; trips: Trip; prefs: PrefsRecord }
type StoreName = keyof Records;

export type Change = { [S in StoreName]: { store: S; put?: readonly Records[S][]; remove?: readonly string[] } }[StoreName];

export interface Repository {
  /** False when changes will be lost on reload. */
  persistent: boolean;
  load(): Promise<Data>;
  /** All changes are saved, or none are. */
  apply(changes: readonly Change[]): Promise<void>;
}

const STORES: readonly StoreName[] = ['items', 'looks', 'trips', 'prefs'];
export const DEFAULT_PREFS: Prefs = { unit: 'F', samplesSeeded: false };

type Schema = DBSchema & { [S in StoreName]: { key: string; value: Records[S] } };

const isItem = (i: Partial<Item>): i is Item =>
  typeof i.name === 'string' && typeof i.type === 'string' && isColorId(i.color ?? '')
  && CATEGORIES.some((c) => c.id === i.category) && (i.image?.kind === 'url' || i.image?.kind === 'stored');
const isLook = (l: Partial<Look>): l is Look => typeof l.pieces === 'object' && l.pieces !== null && Array.isArray(l.reasons);
const isTrip = (t: Partial<Trip>): t is Trip => Array.isArray(t.entries) && Array.isArray(t.ticked);

const withUnit = <T extends { unit: TempUnit }>(record: T): T => ({ ...record, unit: record.unit === 'C' ? 'C' : 'F' });
const newestFirst = (a: { createdAt: number }, b: { createdAt: number }) => b.createdAt - a.createdAt;
const tidy = (items: Item[], looks: Look[], trips: Trip[], prefs?: PrefsRecord): Data => ({
  items: items.filter(isItem).sort((a, b) => a.createdAt - b.createdAt),
  looks: looks.filter(isLook).map(withUnit).sort(newestFirst),
  trips: trips.filter(isTrip).map(withUnit).sort(newestFirst),
  prefs: { unit: prefs?.unit === 'C' ? 'C' : 'F', samplesSeeded: prefs?.samplesSeeded ?? DEFAULT_PREFS.samplesSeeded },
});

function createDatabaseRepository(db: IDBPDatabase<Schema>): Repository {
  return {
    persistent: true,
    async load() {
      const [items, looks, trips, prefs] = await Promise.all([
        db.getAll('items'), db.getAll('looks'), db.getAll('trips'), db.get('prefs', 'prefs'),
      ]);
      return tidy(items, looks, trips, prefs);
    },
    async apply(changes) {
      const tx = db.transaction([...STORES], 'readwrite');
      // Handled below; this stops a second "unhandled" report for the same failure.
      tx.done.catch(() => undefined);
      try {
        for (const { store, put = [], remove = [] } of changes) {
          for (const id of remove) await tx.objectStore(store).delete(id);
          for (const record of put) await tx.objectStore(store).put(record);
        }
      } catch (error) {
        try { tx.abort(); } catch { /* already aborted by the failed write */ }
        throw error;
      }
      await tx.done;
    },
  };
}

export function createMemoryRepository(): Repository {
  let stores: Record<StoreName, ReadonlyMap<string, { id: string }>> = {
    items: new Map(), looks: new Map(), trips: new Map(), prefs: new Map(),
  };
  const all = <T>(store: StoreName) => [...stores[store].values()] as T[];
  return {
    persistent: false,
    async load() {
      return tidy(all<Item>('items'), all<Look>('looks'), all<Trip>('trips'), all<PrefsRecord>('prefs')[0]);
    },
    async apply(changes) {
      stores = changes.reduce((state, { store, put = [], remove = [] }) => {
        const kept = [...state[store]].filter(([id]) => !remove.includes(id));
        return { ...state, [store]: new Map([...kept, ...put.map((r) => [r.id, r] as [string, { id: string }])]) };
      }, stores);
    },
  };
}

/** Opens the browser database, or an in-memory stand-in if storage is blocked. */
export async function openRepository(): Promise<Repository> {
  try {
    const db = await openDB<Schema>('pegrail', 1, {
      upgrade(database) {
        for (const store of STORES) database.createObjectStore(store, { keyPath: 'id' });
      },
    });
    return createDatabaseRepository(db);
  } catch (error) {
    console.warn('Browser storage is unavailable; changes will last until this tab closes.', error);
    return createMemoryRepository();
  }
}

export const storageMessage = (error: unknown): string =>
  error instanceof DOMException && error.name === 'QuotaExceededError'
    ? 'This browser is out of space, so that was not saved. Delete a few pieces or free up storage, then try again.'
    : 'That could not be saved in this browser. Try again, or reload the page.';
