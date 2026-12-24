import sharp from 'sharp';
import { ImportError } from './importError.js';

const SIDE = 1000;
const MIN_SIDE = 120;
const MAX_PIXELS = 40_000_000;
const TIMEOUT_SECONDS = 5;

// Each import is a one-off, so there is nothing worth remembering between them.
sharp.cache(false);
sharp.concurrency(1);
// Enforce the allowed decoders in libvips itself, even for misleading headers.
sharp.block({ operation: ['VipsForeignLoad'] });
sharp.unblock({ operation: [
  'VipsForeignLoadJpegBuffer', 'VipsForeignLoadPngBuffer', 'VipsForeignLoadWebpBuffer',
  'VipsForeignLoadNsgifBuffer', 'VipsForeignLoadHeifBuffer',
] });

/** Judged by content, never by what the shop calls it. SVG is left out: it can carry scripts and load other files. */
const SIGNATURES = /** @type {const} */ ([[0, 'ffd8ff'], [0, '89504e470d0a1a0a'], [0, '47494638'], [8, '57454250'], [4, '6674797061766966'], [4, '6674797061766973']]);
/** @param {Buffer} bytes */
const isPhoto = (bytes) => SIGNATURES.some(([at, hex]) =>
  (at !== 8 || bytes.toString('hex', 0, 4) === '52494646') && bytes.subarray(at, at + hex.length / 2).toString('hex') === hex);

/** @typedef {{ data: string, mime: 'image/jpeg', width: number, height: number }} PreparedPhoto */

/**
 * Redraws a shop's photo as a small JPEG on white. The original bytes and their metadata are never passed on.
 * @param {Buffer} bytes
 * @returns {Promise<PreparedPhoto>}
 */
export async function preparePhoto(bytes) {
  if (!isPhoto(bytes)) throw new ImportError('unsupported');
  try {
    const { data, info } = await sharp(bytes, { limitInputPixels: MAX_PIXELS, failOn: 'error', pages: 1 })
      .rotate()
      .resize({ width: SIDE, height: SIDE, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 86 })
      .timeout({ seconds: TIMEOUT_SECONDS })
      .toBuffer({ resolveWithObject: true });
    if (Math.min(info.width, info.height) < MIN_SIDE) throw new ImportError('unsupported');
    return { data: data.toString('base64'), mime: 'image/jpeg', width: info.width, height: info.height };
  } catch {
    throw new ImportError('unsupported');
  }
}
