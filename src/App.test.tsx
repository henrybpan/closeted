import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { SAMPLE_ITEMS } from './domain/samples';
import type * as Photo from './lib/photo';
import { createMemoryRepository, openRepository, type Repository } from './state/repository';
import { makeItem } from './test/factory';

vi.mock('./lib/photo', async (original) => {
  const real = await original<typeof Photo>();
  const canvas = () => Object.assign(document.createElement('canvas'), { width: 400, height: 500, toDataURL: () => 'data:,' });
  return {
    ...real,
    decodePhoto: vi.fn(async (file: File) => {
      const problem = real.describeFileProblem(file);
      if (problem) throw new real.PhotoError(problem);
      return canvas();
    }),
    preparePhoto: vi.fn((_c: HTMLCanvasElement, s: Photo.PhotoSettings) => ({
      canvas: canvas(), garment: s.clean ? { x: 40, y: 50, width: 300, height: 400 } : null, color: 'burgundy', plainBackdrop: true, problem: null,
    })),
    cropPhoto: vi.fn(() => canvas()),
    encodePhoto: vi.fn(async () => ({ kind: 'stored', bytes: new ArrayBuffer(4), mime: 'image/webp' })),
  };
});

const user = userEvent.setup();
const seeded = async (items = SAMPLE_ITEMS): Promise<Repository> => {
  const repo = createMemoryRepository();
  await repo.apply([{ store: 'items', put: items }, { store: 'prefs', put: [{ id: 'prefs', unit: 'F', samplesSeeded: true }] }]);
  return { ...repo, persistent: true };
};
const start = async (repo?: Repository) => {
  const view = render(<App open={repo ? async () => repo : openRepository} />);
  await screen.findByRole('heading', { level: 1, name: 'Closet' });
  return view;
};
const go = async (name: string) => {
  await user.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name }));
  await screen.findByRole('heading', { level: 1, name });
};
const piece = (name: string) => screen.getByRole('button', { name });
const dialog = () => screen.getByRole('dialog');
const looks = () => screen.getAllByRole('article');

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  window.location.hash = '';
});

describe('closet', () => {
  it('opens on the sample closet, grouped and counted', async () => {
    await start();
    expect(piece('Sand trench coat')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'All 25' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Outerwear 5' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Dresses/ })).toBeNull();
  });
  it('searches and filters, and offers a way back from no results', async () => {
    await start();
    await user.type(screen.getByRole('searchbox', { name: 'Search your closet' }), 'suede');
    expect(piece('Brown suede loafers')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Navy polo' })).toBeNull();
    await user.click(screen.getByRole('button', { name: /Knitwear/ }));
    expect(screen.getByText(/Nothing matches/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(piece('Navy polo')).toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Colour' }), 'olive');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Dress level' }), '1');
    expect(screen.getAllByRole('button', { name: /Olive/ }).map((b) => b.getAttribute('aria-label'))).toEqual(['Olive shorts']);
  });
  it('edits a piece and keeps the change after a reload', async () => {
    const view = await start();
    await user.click(piece('Navy polo'));
    expect(within(dialog()).getByText('Cotton piqué')).toBeInTheDocument();
    await user.click(within(dialog()).getByRole('button', { name: 'Edit' }));
    const name = within(dialog()).getByRole('textbox', { name: 'Name' });
    await user.clear(name);
    await user.click(within(dialog()).getByRole('button', { name: 'Save changes' }));
    expect(within(dialog()).getByText('Give it a name.')).toBeInTheDocument();
    await user.type(name, 'Tennis polo');
    await user.type(within(dialog()).getByRole('textbox', { name: 'Notes' }), 'Shrinks');
    await user.click(within(dialog()).getByRole('button', { name: 'Save changes' }));
    await screen.findByRole('button', { name: 'Tennis polo' });
    view.unmount();
    await start();
    await user.click(await screen.findByRole('button', { name: 'Tennis polo' }));
    expect(within(dialog()).getByText('Shrinks')).toBeInTheDocument();
  });
  it('keeps a personal replacement photo through sample removal, reload and restore', async () => {
    const view = await start();
    await user.click(piece('Navy polo'));
    await user.click(within(dialog()).getByRole('button', { name: 'Edit' }));
    await user.upload(within(dialog()).getByLabelText('Choose a photo'), new File(['x'], 'mine.jpg', { type: 'image/jpeg' }));
    await within(dialog()).findByRole('button', { name: 'Turn' });
    await user.click(within(dialog()).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(piece('Remove samples'));
    await user.click(within(dialog()).getByRole('button', { name: 'Remove 24 samples' }));
    await screen.findByRole('button', { name: 'All 1' });
    view.unmount();
    await start();
    expect(piece('Navy polo').querySelector('img')?.src).toMatch(/^blob:/);
    await user.click(piece('Bring back samples'));
    await screen.findByRole('button', { name: 'All 25' });
    expect(piece('Navy polo').querySelector('img')?.src).toMatch(/^blob:/);
    expect(screen.queryByRole('button', { name: 'Bring back samples' })).toBeNull();
  });
  it('asks before deleting, and can undo', async () => {
    await start();
    await user.click(piece('Navy cap'));
    await user.click(within(dialog()).getByRole('button', { name: 'Delete' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Keep it' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Delete' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Delete this piece' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Navy cap' })).toBeNull());
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    expect(await screen.findByRole('button', { name: 'Navy cap' })).toBeInTheDocument();
  });
  it('adds a photo of a personal piece, then removes only the samples', async () => {
    await start();
    await user.click(screen.getByRole('button', { name: 'Add a piece' }));
    const input = within(dialog()).getByLabelText('Choose a photo');
    await userEvent.setup({ applyAccept: false }).upload(input, new File(['x'], 'cv.pdf', { type: 'application/pdf' }));
    expect(await within(dialog()).findByText(/JPEG, PNG or WebP/)).toBeInTheDocument();
    await user.upload(input, new File(['x'], 'knit.jpg', { type: 'image/jpeg' }));
    await user.click(await within(dialog()).findByRole('button', { name: 'Turn' }));
    await user.click(within(dialog()).getByRole('checkbox', { name: /Clear a plain background/ }));
    await user.type(within(dialog()).getByRole('textbox', { name: 'Name' }), 'Merlot roll neck');
    await user.selectOptions(within(dialog()).getByRole('combobox', { name: 'Category' }), 'knitwear');
    await user.selectOptions(within(dialog()).getByRole('combobox', { name: 'Type' }), 'Roll neck');
    expect(within(dialog()).getByRole('radio', { name: 'Burgundy' })).toBeChecked();
    await user.click(within(dialog()).getByRole('button', { name: 'Add to closet' }));
    await screen.findByRole('button', { name: 'Merlot roll neck' });
    await user.click(screen.getByRole('button', { name: 'Remove samples' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Remove 25 samples' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Navy polo' })).toBeNull());
    expect(piece('Merlot roll neck')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Bring back samples' }));
    expect(await screen.findByRole('button', { name: 'Navy polo' })).toBeInTheDocument();
  });
  it('will not lose a half-finished piece without asking', async () => {
    await start();
    await user.click(screen.getByRole('button', { name: 'Add a piece' }));
    await user.type(within(dialog()).getByRole('textbox', { name: 'Name' }), 'Half');
    await user.click(within(dialog()).getByRole('button', { name: 'Close' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Keep editing' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Close' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Discard' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('keeps the form open and explains when storage is full', async () => {
    const repo = await seeded();
    await start({ ...repo, apply: () => Promise.reject(new DOMException('full', 'QuotaExceededError')) });
    await user.click(piece('Navy polo'));
    await user.click(within(dialog()).getByRole('button', { name: 'Edit' }));
    await user.type(within(dialog()).getByRole('textbox', { name: 'Name' }), '!');
    await user.click(within(dialog()).getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/out of space/)).toBeInTheDocument();
    expect(within(dialog()).getByRole('textbox', { name: 'Name' })).toHaveValue('Navy polo!');
  });
  it('warns when nothing can be kept', async () => {
    await start(createMemoryRepository());
    expect(screen.getByText(/will be gone when you close this tab/)).toBeInTheDocument();
  });
  it('welcomes an empty closet', async () => {
    await start(await seeded([]));
    expect(screen.getByRole('heading', { name: 'Your closet is empty' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Use the sample closet' }));
    expect(await screen.findByRole('button', { name: 'Navy polo' })).toBeInTheDocument();
  });
});

describe('outfits', () => {
  it('builds looks from a sentence and shows what it understood', async () => {
    await start(await seeded());
    await go('Outfits');
    const box = screen.getByRole('textbox', { name: 'What are you dressing for?' });
    await user.clear(box);
    await user.type(box, 'office, 50 degrees, rain, no jeans');
    await user.click(screen.getByRole('button', { name: 'Find outfits' }));
    expect(looks()).toHaveLength(3);
    for (const chip of ['Office', 'Smart', '50°F', 'Rain', 'No jeans']) expect(screen.getByText(chip)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Swap .*jeans/i })).toBeNull();
  });
  it('styles a piece from the closet and holds it through new ideas', async () => {
    await start(await seeded());
    await user.click(piece('Olive cardigan'));
    await user.click(within(dialog()).getByRole('button', { name: 'Style this piece' }));
    await screen.findByRole('heading', { level: 1, name: 'Outfits' });
    const everyLookHolds = () => looks().forEach((l) =>
      expect(within(l).getByRole('button', { name: 'Hold Olive cardigan' })).toHaveAttribute('aria-pressed', 'true'));
    everyLookHolds();
    const before = looks().map((l) => l.getAttribute('aria-label'));
    await user.click(screen.getByRole('button', { name: 'New ideas' }));
    everyLookHolds();
    expect(looks().map((l) => l.getAttribute('aria-label'))).not.toEqual(before);
    await user.click(screen.getByRole('button', { name: 'Let go of Olive cardigan' }));
    expect(screen.queryByRole('button', { name: 'Let go of Olive cardigan' })).toBeNull();
  });
  it('swaps, leaves out and adds a piece, then saves the look', async () => {
    await start(await seeded());
    await go('Outfits');
    const look = () => looks()[0]!;
    const shoes = within(look()).getByRole('button', { name: /^Swap .*(sneakers|boots|loafers)/i });
    const was = shoes.getAttribute('aria-label')!;
    await user.click(shoes);
    const tray = within(look()).getByRole('group', { name: 'Other shoes' });
    const choice = within(tray).getAllByRole('button').find((b) => b.getAttribute('aria-label')?.startsWith('Wear '))!;
    const next = choice.getAttribute('aria-label')!.replace('Wear ', '');
    await user.click(choice);
    expect(within(look()).getByRole('button', { name: `Swap ${next}` })).toBeInTheDocument();
    expect(within(look()).queryByRole('button', { name: was })).toBeNull();
    const accessory = within(look()).queryByRole('button', { name: /^Swap .*(cap|belt)/i });
    if (accessory) {
      await user.click(accessory);
      await user.click(within(look()).getByRole('button', { name: 'Leave out' }));
    }
    await user.click(within(look()).getByRole('button', { name: 'Add accessory' }));
    await user.click(within(look()).getByRole('button', { name: 'Wear Navy cap' }));
    expect(within(look()).getByRole('button', { name: 'Swap Navy cap' })).toBeInTheDocument();
    await user.click(within(look()).getByRole('button', { name: 'Save look' }));
    expect(await within(look()).findByRole('button', { name: 'Saved' })).toBeInTheDocument();
    await go('Saved');
    expect(looks()).toHaveLength(1);
    expect(within(look()).getByAltText('Navy cap')).toBeInTheDocument();
  });
  it('survives a saved look losing a piece', async () => {
    const repo = await seeded();
    await repo.apply([{ store: 'looks', put: [{ id: 'l', title: 'Old favourite', brief: 'dinner', unit: 'F', createdAt: 1, reasons: [],
      pieces: { top: 'sample-white-tee', bottom: 'gone', shoes: 'sample-white-sneakers' } }] }]);
    await start(repo);
    await go('Saved');
    expect(screen.getByText(/1 piece is no longer in your closet/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Open in Outfits' }));
    expect(looks()).toHaveLength(1);
    await user.click(within(looks()[0]!).getByRole('button', { name: 'Add trousers' }));
    await go('Saved');
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    expect(await screen.findByText(/No saved looks yet/)).toBeInTheDocument();
  });
  it('explains itself when there is not enough to work with', async () => {
    await start(await seeded([makeItem({ name: 'Lonely tee' })]));
    await go('Outfits');
    expect(screen.getByText(/One piece is a start/)).toBeInTheDocument();
  });
  it('switches temperature unit', async () => {
    await start(await seeded());
    await user.click(screen.getByRole('radio', { name: '°C' }));
    await go('Outfits');
    expect(await screen.findByText('16°C')).toBeInTheDocument();
  });
});

describe('packing', () => {
  const plan = async () => {
    await go('Packing');
    await user.click(screen.getByRole('button', { name: 'Plan the trip' }));
    expect(screen.getByText('Add where you are going.')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'Where to?' }), 'Lisbon');
    await user.type(screen.getByLabelText('Leaving'), '2027-04-02');
    await user.type(screen.getByLabelText('Coming back'), '2027-04-05');
    await user.type(screen.getByRole('textbox', { name: 'Expected weather' }), 'mid 60s, some rain');
    await user.type(screen.getByRole('textbox', { name: 'Plans' }), 'Fri: dinner{enter}museum');
    await user.click(screen.getByRole('button', { name: 'Plan the trip' }));
    await screen.findByRole('heading', { name: 'Lisbon' });
  };
  it('plans days, swaps within one, and keeps ticks after a reload', async () => {
    const view = await start();
    await plan();
    expect(screen.getByRole('button', { name: /Fri, Apr 2.*Dinner/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Sat, Apr 3.*Museum/ }));
    await user.click(within(dialog()).getByRole('button', { name: /^Swap .*(sneakers|boots|loafers)/i }));
    const wear = within(dialog()).getAllByRole('button', { name: /^Wear / })[0]!;
    const shoes = wear.getAttribute('aria-label')!.replace('Wear ', '');
    await user.click(wear);
    await user.click(within(dialog()).getByRole('button', { name: 'Close' }));
    expect(await screen.findByRole('checkbox', { name: new RegExp(shoes) })).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: /Toiletries/ }));
    await user.click(screen.getByRole('checkbox', { name: new RegExp(shoes) }));
    await waitFor(() => expect(screen.getByText(/^2 of \d+ packed/)).toBeInTheDocument());
    view.unmount();
    window.location.hash = '';
    await start();
    await go('Packing');
    expect(screen.getByRole('checkbox', { name: /Toiletries/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: new RegExp(shoes) })).toBeChecked();
  });
  it('preserves the original temperature unit on trip edits after preferences change', async () => {
    const repo = await seeded();
    await start(repo);
    await plan();
    await user.click(screen.getByRole('radio', { name: '°C' }));
    await waitFor(async () => expect((await repo.load()).prefs.unit).toBe('C'));
    await user.click(piece('Edit trip'));
    expect(piece('Mild, 63°F')).toBeInTheDocument();
    await user.click(piece('Update the trip'));
    await screen.findByRole('heading', { name: 'Lisbon' });
    expect((await repo.load()).trips[0]?.unit).toBe('F');
  });
  it('edits and deletes a trip', async () => {
    await start();
    await plan();
    await user.click(screen.getByRole('button', { name: 'Edit trip' }));
    const where = screen.getByRole('textbox', { name: 'Where to?' });
    expect(where).toHaveValue('Lisbon');
    await user.clear(where);
    await user.type(where, 'Porto');
    await user.click(screen.getByRole('button', { name: 'Update the trip' }));
    await screen.findByRole('heading', { name: 'Porto' });
    await user.click(screen.getByRole('button', { name: 'Delete trip' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Delete this trip' }));
    expect(await screen.findByRole('button', { name: 'Plan the trip' })).toBeInTheDocument();
  });
});

describe('gaps', () => {
  it('reports on the real closet and links to outfits', async () => {
    await start(await seeded());
    await go('Gaps');
    const formal = screen.getByRole('row', { name: /Formal events/ });
    expect(formal).toHaveTextContent('Missing');
    expect(screen.getByRole('heading', { name: 'What would help most' })).toBeInTheDocument();
    await user.click(within(screen.getByRole('row', { name: /Dinner out/ })).getByRole('button', { name: /See outfits/ }));
    await screen.findByRole('heading', { level: 1, name: 'Outfits' });
    expect(looks()).toHaveLength(3);
  });
});
