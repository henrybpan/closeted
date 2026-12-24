import type { ColorId } from '../domain/color';
import type { ItemImage } from '../domain/types';
import { contentBounds, cutBackground, dominantColor, padBounds, readBackground, type Bounds } from './pixels';

export const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 25 * 1024 * 1024;
const MIN_SIDE = 80;
const MAX_PIXELS = 80_000_000;
const WORKING_SIDE = 1000;
const SAVED_SIDE = 900;

export class PhotoError extends Error {}

export function describeFileProblem(file: File): string | null {
  if (/heic|heif/i.test(file.type) || /\.hei[cf]$/i.test(file.name)) {
    return 'This browser cannot read HEIC photos. Export it as a JPEG and try again.';
  }
  if (!ACCEPTED_TYPES.includes(file.type)) return 'Choose a JPEG, PNG or WebP photo.';
  if (file.size === 0) return 'That file is empty. Choose another photo.';
  return file.size > MAX_BYTES ? 'That photo is over 25 MB. Choose a smaller one.' : null;
}

export function fitWithin(width: number, height: number, limit: number): { width: number; height: number } {
  const scale = Math.min(1, limit / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new PhotoError('This browser could not open the photo editor.');
  return [canvas, context];
}

/** Reads a photo and scales it to a comfortable working size. */
export async function decodePhoto(file: File): Promise<HTMLCanvasElement> {
  const problem = describeFileProblem(file);
  if (problem) throw new PhotoError(problem);
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new PhotoError('That file could not be opened as a photo. It may be damaged.');
  }
  try {
    if (Math.min(bitmap.width, bitmap.height) < MIN_SIDE) throw new PhotoError(`That photo is too small. Use one at least ${MIN_SIDE} pixels wide.`);
    if (bitmap.width * bitmap.height > MAX_PIXELS) throw new PhotoError('That photo is too large to edit here. Choose a smaller one.');
    const size = fitWithin(bitmap.width, bitmap.height, WORKING_SIDE);
    const [canvas, context] = makeCanvas(size.width, size.height);
    context.drawImage(bitmap, 0, 0, size.width, size.height);
    return canvas;
  } finally {
    bitmap.close();
  }
}

export interface PhotoSettings { turns: number; clean: boolean; tolerance: number }
export interface Prepared {
  canvas: HTMLCanvasElement;
  /** Where the garment sits, when the backdrop could be cleared. */
  garment: Bounds | null;
  color: ColorId | null;
  plainBackdrop: boolean;
  problem: string | null;
}

function rotate(source: HTMLCanvasElement, turns: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const sideways = turns % 2 === 1;
  const [canvas, context] = makeCanvas(sideways ? source.height : source.width, sideways ? source.width : source.height);
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate((turns * Math.PI) / 2);
  context.drawImage(source, -source.width / 2, -source.height / 2);
  context.setTransform(1, 0, 0, 1, 0, 0);
  return [canvas, context];
}

/** Turns the photo and, if asked, clears a plain backdrop. Runs entirely in this browser. */
export function preparePhoto(source: HTMLCanvasElement, { turns, clean, tolerance }: PhotoSettings): Prepared {
  const [canvas, context] = rotate(source, turns);
  const { width, height } = canvas;
  const pixels = context.getImageData(0, 0, width, height);
  const plainBackdrop = readBackground(pixels).plain;
  const cut = cutBackground(pixels, tolerance);
  const worked = cut.removed > 0.02 && cut.removed < 0.98;
  const color = dominantColor(worked ? cut : pixels);
  if (!clean) return { canvas, garment: null, color, plainBackdrop, problem: null };
  if (!worked) {
    const problem = cut.removed >= 0.98
      ? 'The piece is too close in colour to the background, so nothing was removed. Lower the strength or use another photo.'
      : 'The background is too busy to remove here. A plain wall or bedsheet works best.';
    return { canvas, garment: null, color, plainBackdrop, problem };
  }
  context.putImageData(new ImageData(new Uint8ClampedArray(cut.data), width, height), 0, 0);
  const bounds = contentBounds(cut);
  const garment = bounds && padBounds(bounds, Math.round(Math.max(width, height) * 0.03), width, height);
  return { canvas, garment, color, plainBackdrop, problem: null };
}

export function cropPhoto(source: HTMLCanvasElement, crop: Bounds): HTMLCanvasElement {
  const size = fitWithin(crop.width, crop.height, SAVED_SIDE);
  const [canvas, context] = makeCanvas(size.width, size.height);
  context.drawImage(source, crop.x, crop.y, crop.width, crop.height, 0, 0, size.width, size.height);
  return canvas;
}

/** Transparent pictures become WebP (PNG in browsers that cannot write WebP); others become JPEG. */
export async function encodePhoto(canvas: HTMLCanvasElement, transparent: boolean): Promise<ItemImage> {
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, transparent ? 'image/webp' : 'image/jpeg', 0.86);
  });
  if (!blob) throw new PhotoError('The photo could not be prepared for saving. Try again.');
  return { kind: 'stored', bytes: await new Response(blob).arrayBuffer(), mime: blob.type };
}
