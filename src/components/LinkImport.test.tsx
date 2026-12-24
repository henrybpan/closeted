import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import type * as Photo from '../lib/photo';
import { createMemoryRepository, type Repository } from '../state/repository';
import { makeItem } from '../test/factory';

vi.mock('../lib/photo', async (original) => {
  const real = await original<typeof Photo>();
  const canvas = () => Object.assign(document.createElement('canvas'), { width: 400, height: 500 });
  return {
    ...real,
    decodePhoto: vi.fn(async (file: File) => { if (file.size === 0 || (await file.text()) === 'broken') throw new real.PhotoError('That file could not be opened as a photo.'); return canvas(); }),
    preparePhoto: vi.fn(() => ({ canvas: canvas(), garment: null, color: 'burgundy', plainBackdrop: false, problem: null })),
    cropPhoto: vi.fn(() => canvas()),
    encodePhoto: vi.fn(async () => ({ kind: 'stored', bytes: new ArrayBuffer(4), mime: 'image/jpeg' })),
  };
});

const user = userEvent.setup();
const LINK = 'https://www.atelier.example.com/court-sneakers';
const image = (text = 'photo') => ({ data: btoa(text), mime: 'image/jpeg', width: 400, height: 500 });
const sneakers = {
  sourceUrl: LINK, name: 'Court sneakers', brand: 'Example Atelier', category: null, color: 'Blue Night', material: 'Upper: 100% Calf Leather', description: 'Nappa leather and suede sneakers.', price: { amount: 420, currency: 'USD' }, image: image(),
};
const scarf = { ...sneakers, sourceUrl: 'https://shop.example.com/scarf', name: 'Long scarf', brand: null, color: null, material: null, description: null, price: null, image: null };
const reply = (body: object, status = 200) => new Response(JSON.stringify(body), { status });
const good = (data: object) => reply({ success: true, data, error: null });
const bad = (code: string) => reply({ success: false, data: null, error: { code, message: 'x' } }, 422);
const server = (...replies: (Response | Error)[]) => {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => { const next = replies.shift()!; if (next instanceof Error) throw next; return next; });
  vi.stubGlobal('fetch', fetch);
  return fetch;
};

let repo: Repository;
beforeEach(async () => {
  window.location.hash = '';
  repo = { ...createMemoryRepository(), persistent: true };
  await repo.apply([{ store: 'items', put: [makeItem({ name: 'Old tee' })] }, { store: 'prefs', put: [{ id: 'prefs', unit: 'F', samplesSeeded: true }] }]);
});
afterEach(() => vi.unstubAllGlobals());

const dialog = () => screen.getByRole('dialog');
const field = (name: string, role = 'textbox') => within(dialog()).getByRole(role, { name });
const press = (name: string) => user.click(within(dialog()).getByRole('button', { name }));
const openForm = async () => {
  render(<App open={async () => repo} />);
  await user.click(await screen.findByRole('button', { name: 'Add a piece' }));
};
const importLink = async (link = LINK) => {
  await user.clear(field('Import from a link'));
  await user.type(field('Import from a link'), link);
  await press('Import');
};

describe('importing from a link', () => {
  it('fills in the form, saves, shows and keeps the shop details', async () => {
    const fetch = server(good(sneakers));
    await openForm();
    await importLink(`${LINK}?utm_source=mail#top`);
    expect(await within(dialog()).findByText(/Filled in from atelier\.example\.com/)).toBeInTheDocument();
    expect(JSON.parse(String(fetch.mock.calls[0]![1].body))).toEqual({ url: LINK });
    expect(field('Name')).toHaveValue('Court sneakers');
    expect(field('Brand')).toHaveValue('Example Atelier');
    expect(field('Category', 'combobox')).toHaveValue('shoes');
    expect(field('Type', 'combobox')).toHaveValue('Sneakers');
    expect(field('Navy', 'radio')).toBeChecked();
    expect(field('Shade')).toHaveValue('Blue Night');
    expect(field('Fabric', 'combobox')).toHaveValue('Leather and suede');
    expect(field('Price')).toHaveValue('420');
    expect(field('Currency', 'combobox')).toHaveValue('USD');
    expect(field('Shop link')).toHaveValue(LINK);
    expect(within(dialog()).getByRole('img', { name: 'Your photo' })).toBeInTheDocument();
    await user.clear(field('Price'));
    await user.type(field('Price'), '399.50');
    await press('Add to closet');

    await user.click(await screen.findByRole('button', { name: 'Court sneakers' }));
    for (const text of ['Example Atelier', 'Navy (Blue Night)', 'Leather and suede']) expect(within(dialog()).getByText(text)).toBeInTheDocument();
    expect(within(dialog()).getByText(/399[.,]50/)).toBeInTheDocument();
    const link = within(dialog()).getByRole('link', { name: /View at atelier\.example\.com/ });
    expect(link).toHaveAttribute('href', LINK);
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');

    await press('Edit');
    expect(within(dialog()).queryByRole('textbox', { name: 'Import from a link' })).toBeNull();
    await user.type(field('Notes'), 'Half size up');
    await press('Save changes');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const saved = (await repo.load()).items.find((i) => i.name === 'Court sneakers');
    expect(saved).toMatchObject({ brand: 'Example Atelier', shade: 'Blue Night', price: { amount: 399.5, currency: 'USD' }, link: LINK, notes: 'Half size up', source: 'personal', image: { kind: 'stored' } });
    expect(saved).not.toHaveProperty('amount');
  });

  it('says what is missing and lets the wearer finish by hand', async () => {
    server(good(scarf));
    await openForm();
    await importLink();
    const status = await within(dialog()).findByText(/did not give/);
    for (const gap of ['brand', 'colour', 'fabric', 'price', 'photo']) expect(status).toHaveTextContent(gap);
    await press('Add to closet');
    expect(within(dialog()).getByText('Add a photo of the piece.')).toBeInTheDocument();
    await user.upload(within(dialog()).getByLabelText('Choose a photo'), new File(['mine'], 'mine.jpg', { type: 'image/jpeg' }));
    await waitFor(() => expect(field('Burgundy', 'radio')).toBeChecked());
    await press('Add to closet');
    await screen.findByRole('button', { name: 'Long scarf' });
    const saved = (await repo.load()).items.find((i) => i.name === 'Long scarf')!;
    expect(saved).toMatchObject({ category: 'accessories', type: 'Scarf', link: 'https://shop.example.com/scarf' });
    expect(saved).not.toHaveProperty('price');
    expect(saved).not.toHaveProperty('brand');
  });

  it('keeps the link and explains the next step when a shop refuses', async () => {
    server(bad('blocked'), new TypeError('Failed to fetch'));
    await openForm();
    await importLink();
    expect(await within(dialog()).findByText(/does not let other sites read its pages/)).toBeInTheDocument();
    expect(field('Shop link')).toHaveValue(LINK);
    expect(field('Name')).toHaveValue('');
    await press('Import');
    expect(await within(dialog()).findByText(/Check your connection/)).toBeInTheDocument();
  });

  it('checks the link before sending anything', async () => {
    const fetch = server();
    await openForm();
    await press('Import');
    expect(within(dialog()).getByText(/Paste a product link first/)).toBeInTheDocument();
    for (const link of ['blue boots', 'http://localhost/x', 'https://me:pw@shop.example.com/']) {
      await importLink(link);
      expect(field('Import from a link')).toHaveAttribute('aria-invalid', 'true');
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it('never overwrites what the wearer typed or their own photo', async () => {
    server(good(sneakers));
    await openForm();
    await user.type(field('Name'), 'My courts');
    await user.click(field('Red', 'radio'));
    await user.upload(within(dialog()).getByLabelText('Choose a photo'), new File(['mine'], 'mine.jpg', { type: 'image/jpeg' }));
    await within(dialog()).findByRole('img', { name: 'Your photo' });
    const { decodePhoto } = await import('../lib/photo');
    const opened = vi.mocked(decodePhoto).mock.calls.length;
    await importLink();
    expect(await within(dialog()).findByText(/Your own photo was kept/)).toBeInTheDocument();
    expect(vi.mocked(decodePhoto).mock.calls).toHaveLength(opened);
    expect(field('Name')).toHaveValue('My courts');
    expect(field('Red', 'radio')).toBeChecked();
    expect(field('Brand')).toHaveValue('Example Atelier');
  });

  it('clears one product before filling in another, photo included', async () => {
    server(good(sneakers), good(scarf));
    await openForm();
    await importLink();
    await within(dialog()).findByText(/Filled in/);
    await user.type(field('Name'), ' edited');
    await importLink('https://shop.example.com/scarf');
    await waitFor(() => expect(field('Name')).toHaveValue('Long scarf'));
    expect(field('Brand')).toHaveValue('');
    expect(field('Price')).toHaveValue('');
    expect(field('White', 'radio')).toBeChecked();
    expect(within(dialog()).queryByRole('img', { name: 'Your photo' })).toBeNull();
  });

  it('carries on without a photo that will not open', async () => {
    server(good({ ...sneakers, color: null, image: image('broken') }));
    await openForm();
    await importLink();
    expect(await within(dialog()).findByText(/did not give/)).toHaveTextContent('photo');
    expect(field('Name')).toHaveValue('Court sneakers');
  });

  it('can be cancelled, and stops when the form closes', async () => {
    let signal: AbortSignal | undefined;
    const hang = vi.fn((_u: string, init: RequestInit) => new Promise<Response>((_r, no) => { signal = init.signal!; signal.addEventListener('abort', () => no(signal!.reason)); }));
    vi.stubGlobal('fetch', hang);
    await openForm();
    await importLink();
    expect(within(dialog()).getByText(/Reading atelier\.example\.com/)).toBeInTheDocument();
    expect(within(dialog()).getByRole('button', { name: 'Add to closet' })).toBeDisabled();
    await press('Import');
    expect(hang).toHaveBeenCalledOnce();
    await press('Cancel import');
    expect(signal!.aborted).toBe(true);
    expect(within(dialog()).getByRole('button', { name: 'Import' })).toHaveFocus();
    expect(await within(dialog()).findByText('Import cancelled.')).toBeInTheDocument();
    expect(within(dialog()).getByRole('button', { name: 'Add to closet' })).toBeEnabled();
    await press('Import');
    await press('Close');
    expect(signal!.aborted).toBe(true);
  });

  it('checks the price and link before saving', async () => {
    await openForm();
    await user.type(field('Name'), 'Thing');
    await user.upload(within(dialog()).getByLabelText('Choose a photo'), new File(['mine'], 'mine.jpg', { type: 'image/jpeg' }));
    await user.type(field('Price'), '40');
    await user.type(field('Shop link'), 'nope nope');
    await press('Add to closet');
    expect(within(dialog()).getByText(/three-letter currency/)).toBeInTheDocument();
    expect(within(dialog()).getByText(/does not look like a shop link/)).toBeInTheDocument();
    await user.type(field('Currency', 'combobox'), 'eur');
    await user.clear(field('Shop link'));
    await press('Add to closet');
    await screen.findByRole('button', { name: 'Thing' });
    expect((await repo.load()).items.find((i) => i.name === 'Thing')?.price).toEqual({ amount: 40, currency: 'EUR' });
  });

  it('finds pieces by brand, and tells the truth about what is sent', async () => {
    await repo.apply([{ store: 'items', put: [makeItem({ name: 'Boots', brand: 'Atelier', link: 'javascript:alert(1)' })] }]);
    render(<App open={async () => repo} />);
    await user.type(await screen.findByRole('searchbox'), 'atelier');
    expect(screen.queryByRole('button', { name: 'Old tee' })).toBeNull();
    expect(screen.getByText(/only that product link is sent/)).toBeInTheDocument();
    expect(screen.queryByText(/Nothing is uploaded/)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Boots' }));
    expect(within(dialog()).queryByRole('link')).toBeNull();
  });
});
