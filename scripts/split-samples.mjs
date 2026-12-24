// Cuts the sample contact sheet into one image per garment.
// Usage: node scripts/split-samples.mjs <sheet.png>
// Cell edges were measured on the 1254 x 1254 sheet; each garment is then
// trimmed to its own pixels and centred on a shared canvas at one scale.
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const Y = [0, 259, 510, 769, 1063, 1254];
const X_FIRST = [0, 268, 509, 754, 990, 1254];
const X_REST = [0, 259, 507, 750, 990, 1254];
const NAMES = [
  ['work-jacket', 'corduroy-trucker', 'leather-bomber', 'trench-coat', 'denim-jacket'],
  ['white-tee', 'washed-black-tee', 'breton-top', 'oxford-shirt', 'navy-polo'],
  ['grey-hoodie', 'cable-knit', 'burgundy-crewneck', 'olive-cardigan', 'navy-half-zip'],
  ['blue-jeans', 'black-jeans', 'khaki-chinos', 'charcoal-trousers', 'olive-shorts'],
  ['white-sneakers', 'chelsea-boots', 'suede-loafers', 'navy-cap', 'leather-belt'],
];
const CANVAS = { width: 600, height: 700 };
const SCALE = 2.2;
const INK_BELOW = 236; // darker than this counts as garment, not paper

const sheet = process.argv[2];
if (!sheet) {
  console.error('Usage: node scripts/split-samples.mjs <sheet.png>');
  process.exit(1);
}
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '../public/samples');
await mkdir(out, { recursive: true });

async function garmentBounds(cell) {
  const { data, info } = await sharp(cell).greyscale().raw().toBuffer({ resolveWithObject: true });
  let [x0, y0, x1, y1] = [info.width, info.height, 0, 0];
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      if (data[(y * info.width + x) * info.channels] >= INK_BELOW) continue;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x);
      y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
  }
  const pad = 4;
  const left = Math.max(0, x0 - pad);
  const top = Math.max(0, y0 - pad);
  return {
    left, top,
    width: Math.min(info.width, x1 + pad + 1) - left,
    height: Math.min(info.height, y1 + pad + 1) - top,
  };
}

for (const [r, row] of NAMES.entries()) {
  const X = r === 0 ? X_FIRST : X_REST;
  for (const [c, name] of row.entries()) {
    const cell = await sharp(sheet)
      .extract({ left: X[c], top: Y[r], width: X[c + 1] - X[c], height: Y[r + 1] - Y[r] })
      .removeAlpha().png().toBuffer();
    const box = await garmentBounds(cell);
    const garment = await sharp(cell).extract(box)
      .resize({ width: Math.round(box.width * SCALE), kernel: 'lanczos3' })
      .linear(255 / 251, 0) // lift the off-white paper to true white
      .sharpen({ sigma: 0.8 }).png().toBuffer();
    const info = await sharp({ create: { ...CANVAS, channels: 3, background: '#fff' } })
      .composite([{ input: garment, gravity: 'centre' }])
      .webp({ quality: 84 }).toFile(path.join(out, `${name}.webp`));
    console.log(name, JSON.stringify(box), `${Math.round(info.size / 1024)}KB`);
  }
}
