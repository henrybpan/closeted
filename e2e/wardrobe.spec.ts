import { expect, test as base, type ConsoleMessage, type Page } from '@playwright/test';
import sharp from 'sharp';
import { SHOP, SNEAKERS } from '../server/testing/fixtureShop.js';

/** Browsers log every refused request. A shop that turns the importer away is an outcome the app handles, not a fault. */
const isRefusedImport = (m: ConsoleMessage) => m.location().url.endsWith('/api/import') && m.text().includes('422');

/** Fails a test on any console error, blocked resource or request to another site. */
const test = base.extend<{ clean: void }>({
  clean: [async ({ page, baseURL }, use) => {
    const problems: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error' && !isRefusedImport(m)) problems.push(m.text()); });
    page.on('pageerror', (e) => problems.push(e.message));
    page.on('request', (r) => { if (!/^(blob|data):/.test(r.url()) && !r.url().startsWith(baseURL!)) problems.push(`Outside request: ${r.url()}`); });
    await use();
    expect(problems).toEqual([]);
  }, { auto: true }],
});

const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name }).click();
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });

/** A burgundy knit photographed on an uneven grey wall. */
const photo = async () => {
  const wall = await sharp({ create: { width: 900, height: 1200, channels: 3, background: '#cfcdc9' } })
    .composite([{ input: Buffer.from('<svg width="900" height="1200"><defs><linearGradient id="g"><stop stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".05"/></linearGradient></defs><rect width="900" height="1200" fill="url(#g)"/><path d="M300 300h300l170 420-90 40-80-180v380H300V580l-80 180-90-40z" fill="#571d28"/></svg>') }])
    .jpeg({ quality: 88 }).toBuffer();
  return { name: 'knit.jpg', mimeType: 'image/jpeg', buffer: wall };
};

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(button(page, 'Teal work jacket')).toBeVisible();
});

test('every sample photo loads and nothing scrolls sideways', async ({ page }) => {
  await page.evaluate(async () => { for (const i of document.images) { i.loading = 'eager'; await i.decode(); } });
  expect(await page.locator('.card img').count()).toBe(25);
  for (const view of ['Closet', 'Outfits', 'Saved', 'Packing', 'Gaps']) {
    await nav(page, view);
    await expect(page.getByRole('heading', { level: 1, name: view })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), view).toBeLessThanOrEqual(0);
  }
});

test('photographs a piece, clears the wall, and keeps it after samples go', async ({ page }) => {
  await button(page, 'Add a piece').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Choose a photo').setInputFiles({ name: 'fake.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') });
  await expect(dialog.getByText(/could not be opened as a photo/)).toBeVisible();
  await dialog.getByLabel('Choose a photo').setInputFiles(await photo());
  await expect(dialog.getByRole('checkbox', { name: 'Clear a plain background' })).toBeChecked();
  await expect(dialog.getByRole('radio', { name: 'Burgundy' })).toBeChecked();
  const cornerAlpha = () => dialog.locator('canvas').evaluate((c: HTMLCanvasElement) => c.getContext('2d')!.getImageData(3, 3, 1, 1).data[3]);
  expect(await cornerAlpha()).toBe(0);
  await dialog.getByRole('checkbox', { name: 'Clear a plain background' }).uncheck();
  await expect.poll(cornerAlpha).toBe(255);
  await dialog.getByRole('checkbox', { name: 'Clear a plain background' }).check();
  await expect.poll(cornerAlpha).toBe(0);

  const box = dialog.locator('.crop-box');
  const before = (await box.boundingBox())!;
  const handle = dialog.getByRole('button', { name: /Crop bottom right/ });
  await handle.focus();
  await page.keyboard.press('ArrowUp');
  await expect.poll(async () => (await box.boundingBox())!.height).toBeLessThan(before.height);
  await page.keyboard.press('ArrowDown');

  await dialog.getByRole('textbox', { name: 'Name' }).fill('Merlot jumper');
  await dialog.getByRole('combobox', { name: 'Category' }).selectOption('knitwear');
  await dialog.getByRole('button', { name: 'Add to closet' }).click();
  await expect(button(page, 'Merlot jumper')).toBeVisible();

  await button(page, 'Remove samples').click();
  await button(page, 'Remove 25 samples').click();
  await expect(button(page, 'Teal work jacket')).toHaveCount(0);
  await page.reload();
  const saved = button(page, 'Merlot jumper').locator('img');
  await expect(saved).toBeVisible();
  const size = await saved.evaluate((i: HTMLImageElement) => [i.naturalWidth, i.naturalHeight]);
  // Cropped to the garment, not the whole wall.
  expect(size[0]!).toBeGreaterThan(400);
  expect(size[1]! / size[0]!).toBeLessThan(1.25);
  await expect(button(page, 'Teal work jacket')).toHaveCount(0);
});

test('asks for an outfit, holds, swaps and saves it', async ({ page }) => {
  await nav(page, 'Outfits');
  await page.getByRole('textbox', { name: 'What are you dressing for?' }).fill('office, 50 degrees, rain, no jeans');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Understood as')).toContainText('No jeans');
  const looks = page.getByRole('article');
  await expect(looks).toHaveCount(3);
  await looks.first().getByRole('button', { name: 'Hold Charcoal trousers' }).or(looks.first().getByRole('button', { name: 'Hold Khaki chinos' })).first().click();
  const held = (await page.getByLabel('Held pieces').textContent())!.replace('×', '');
  await button(page, 'New ideas').click();
  for (const look of await looks.all()) await expect(look.getByRole('button', { name: `Hold ${held}` })).toHaveAttribute('aria-pressed', 'true');
  await looks.first().getByRole('button', { name: /^Swap .*(boots|sneakers|loafers)/i }).click();
  await looks.first().getByRole('button', { name: /^Wear / }).first().click();
  await looks.first().getByRole('button', { name: 'Save look' }).click();
  await expect(looks.first().getByRole('button', { name: 'Saved' })).toBeVisible();
  await page.reload();
  await nav(page, 'Saved');
  await expect(looks).toHaveCount(1);
});

test('packs for a trip and remembers what is ticked', async ({ page }) => {
  await nav(page, 'Packing');
  await page.getByLabel('Where to?').fill('Lisbon');
  await page.getByLabel('Leaving').fill('2027-04-02');
  await page.getByLabel('Coming back').fill('2027-04-05');
  await button(page, 'Mild, 63°F').click();
  await page.getByRole('textbox', { name: 'Plans' }).fill('Fri: dinner\nSunday: hike\nmuseum');
  await button(page, 'Plan the trip').click();
  await expect(page.getByRole('heading', { name: 'Lisbon' })).toBeVisible();
  await button(page, 'Fri, Apr 2: Dinner').click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('checkbox', { name: /Toiletries/ }).check();
  await page.getByRole('checkbox', { name: /Socks/ }).check();
  await expect(page.getByText(/^2 of \d+ packed$/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole('checkbox', { name: /Toiletries/ })).toBeChecked();
});

test('two tabs stay in step', async ({ page, context }) => {
  const other = await context.newPage();
  await other.goto('/');
  await expect(button(other, 'Navy cap')).toBeVisible();
  await button(page, 'Navy cap').click();
  await button(page, 'Delete').click();
  await button(page, 'Delete this piece').click();
  await expect(button(other, 'Navy cap')).toHaveCount(0);
});

test('gaps lead to an outfit', async ({ page }) => {
  await nav(page, 'Gaps');
  await button(page, 'See outfits for Dinner out').click();
  await expect(page.getByRole('article')).toHaveCount(3);
});

test('imports a piece from a shop link and keeps it', async ({ page }) => {
  const sent: string[] = [];
  page.on('request', (r) => { if (r.method() === 'POST') sent.push(`${new URL(r.url()).pathname} ${r.postData()}`); });
  await button(page, 'Add a piece').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Import from a link').fill(`${SNEAKERS}?utm_source=newsletter&fbclid=abc#reviews`);
  await page.keyboard.press('Enter');
  await expect(dialog.getByText('Filled in from atelier.example.com.')).toBeVisible();
  // Only the bare link leaves the browser.
  expect(sent).toEqual([`/api/import ${JSON.stringify({ url: SNEAKERS })}`]);

  await expect(dialog.getByRole('textbox', { name: 'Name' })).toHaveValue('Court sneakers');
  await expect(dialog.getByRole('textbox', { name: 'Brand' })).toHaveValue('Example Atelier');
  await expect(dialog.getByRole('combobox', { name: 'Type' })).toHaveValue('Sneakers');
  await expect(dialog.getByRole('radio', { name: 'Navy' })).toBeChecked();
  await expect(dialog.getByRole('textbox', { name: 'Price' })).toHaveValue('420');
  // The shop's photo goes through the usual editor: its plain backdrop is cleared and it is cropped to the shoe.
  await expect(dialog.getByRole('checkbox', { name: 'Clear a plain background' })).toBeChecked();
  const alphaAt = (x: number, y: number) => dialog.locator('canvas').evaluate((c: HTMLCanvasElement, [px, py]) => c.getContext('2d')!.getImageData(px! * c.width, py! * c.height, 1, 1).data[3], [x, y]);
  expect([await alphaAt(0.02, 0.02), await alphaAt(0.4, 0.55)]).toEqual([0, 255]);
  expect(await dialog.evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(0);
  await dialog.getByRole('textbox', { name: 'Name' }).fill('Blue courts');
  await dialog.getByRole('button', { name: 'Add to closet' }).click();
  await expect(button(page, 'Blue courts')).toBeVisible();

  await page.reload();
  await button(page, 'Blue courts').click();
  await expect(dialog.getByText('Navy (Blue Night)')).toBeVisible();
  await expect(dialog.getByText('$420')).toBeVisible();
  await expect(dialog.getByRole('link', { name: /View at atelier.example.com/ })).toHaveAttribute('href', SNEAKERS);
  const image = dialog.locator('.detail-photo img');
  await expect(image).toHaveAttribute('src', /^blob:/);
  expect(await image.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(400);
  await dialog.getByRole('button', { name: 'Edit' }).click();
  await dialog.getByRole('textbox', { name: 'Notes' }).fill('Runs small');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await button(page, 'Blue courts').click();
  await expect(dialog.getByText('Runs small')).toBeVisible();
  await expect(dialog.getByRole('link', { name: /View at/ })).toHaveAttribute('href', SNEAKERS);
  await expect(dialog.getByText('Example Atelier')).toBeVisible();
});

test('finishes a piece by hand when a shop refuses', async ({ page }) => {
  await button(page, 'Add a piece').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Import from a link').fill(`${SHOP}/closed-door`);
  await dialog.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(dialog.getByText(/does not let other sites read its pages/)).toBeVisible();
  await expect(dialog.getByRole('textbox', { name: 'Shop link' })).toHaveValue(`${SHOP}/closed-door`);
  await dialog.getByLabel('Choose a photo').setInputFiles(await photo());
  await expect(dialog.getByRole('radio', { name: 'Burgundy' })).toBeChecked();
  await dialog.getByRole('textbox', { name: 'Name' }).fill('Shop knit');
  await dialog.getByRole('button', { name: 'Add to closet' }).click();
  await button(page, 'Shop knit').click();
  await expect(dialog.getByRole('link', { name: /View at/ })).toHaveAttribute('href', `${SHOP}/closed-door`);
});

test('the importer turns away other sites and private addresses', async ({ request, baseURL }) => {
  const post = (url: string, headers: Record<string, string> = {}) => request.post('/api/import', { headers: { 'content-type': 'application/json', origin: baseURL!, ...headers }, data: { url } });
  expect((await post(SNEAKERS, { origin: 'https://elsewhere.example.com' })).status()).toBe(403);
  expect((await post('http://169.254.169.254/latest/meta-data')).status()).toBe(400);
  expect((await request.get('/api/import')).status()).toBe(405);
  expect((await post(SNEAKERS)).status()).toBe(200);
});
