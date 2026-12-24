import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { makeItem } from '../test/factory';
import { createMemoryRepository, openRepository, storageMessage } from './repository';

beforeEach(() => { globalThis.indexedDB = new IDBFactory(); });

describe('repository', () => {
  it('keeps pieces, including photo bytes, between visits', async () => {
    const photo = makeItem({ image: { kind: 'stored', bytes: new Uint8Array([1, 2, 3]).buffer, mime: 'image/webp' } });
    const first = await openRepository();
    expect(first.persistent).toBe(true);
    await first.apply([{ store: 'items', put: [photo] }, { store: 'prefs', put: [{ id: 'prefs', unit: 'C', samplesSeeded: true }] }]);
    const again = await (await openRepository()).load();
    expect(again.items).toHaveLength(1);
    const image = again.items[0]!.image;
    expect(image.kind === 'stored' && [...new Uint8Array(image.bytes)]).toEqual([1, 2, 3]);
    expect(again.prefs).toEqual({ unit: 'C', samplesSeeded: true });
  });
  it('removes records and applies a group of changes together', async () => {
    const repo = await openRepository();
    const [a, b] = [makeItem(), makeItem()];
    await repo.apply([{ store: 'items', put: [a, b] }]);
    await expect(repo.apply([
      { store: 'items', remove: [a.id] },
      { store: 'items', put: [{ ...b, name: (() => {}) as unknown as string }] },
    ])).rejects.toThrow();
    expect((await repo.load()).items).toHaveLength(2);
    await repo.apply([{ store: 'items', remove: [a.id] }]);
    expect((await repo.load()).items.map((i) => i.id)).toEqual([b.id]);
  });
  it('skips records it cannot read rather than failing to open', async () => {
    const repo = await openRepository();
    await repo.apply([{ store: 'items', put: [makeItem(), { id: 'junk' } as never] }]);
    expect((await repo.load()).items).toHaveLength(1);
  });
  it('falls back to memory when the browser blocks storage', async () => {
    globalThis.indexedDB = { open: () => { throw new Error('blocked'); } } as unknown as IDBFactory;
    const repo = await openRepository();
    expect(repo.persistent).toBe(false);
    const item = makeItem();
    await repo.apply([{ store: 'items', put: [item] }]);
    expect((await repo.load()).items).toEqual([item]);
    await repo.apply([{ store: 'items', remove: [item.id] }]);
    expect((await createMemoryRepository().load()).items).toEqual([]);
  });
  it('explains a full disk plainly', () => {
    expect(storageMessage(new DOMException('x', 'QuotaExceededError'))).toMatch(/out of space/);
    expect(storageMessage(new Error('x'))).toMatch(/could not be saved/);
  });
});
