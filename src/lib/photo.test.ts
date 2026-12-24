import { afterEach, describe, expect, it, vi } from 'vitest';
import { decodePhoto, describeFileProblem, encodePhoto, fitWithin, PhotoError } from './photo';

const file = (type: string, size = 10, name = 'a.jpg') => {
  const f = new File(['x'], name, { type });
  Object.defineProperty(f, 'size', { value: size });
  return f;
};
afterEach(() => vi.unstubAllGlobals());

describe('photo checks', () => {
  it('accepts common photo formats', () => {
    for (const t of ['image/jpeg', 'image/png', 'image/webp']) expect(describeFileProblem(file(t))).toBeNull();
  });
  it('explains what is wrong with others', () => {
    expect(describeFileProblem(file('application/pdf'))).toMatch(/JPEG, PNG or WebP/);
    expect(describeFileProblem(file('image/heic'))).toMatch(/HEIC/);
    expect(describeFileProblem(file('', 10, 'IMG.HEIC'))).toMatch(/HEIC/);
    expect(describeFileProblem(file('image/png', 0))).toMatch(/empty/);
    expect(describeFileProblem(file('image/png', 30 * 1024 * 1024))).toMatch(/25 MB/);
  });
  it('fits a picture inside a limit without enlarging it', () => {
    expect(fitWithin(4000, 3000, 1000)).toEqual({ width: 1000, height: 750 });
    expect(fitWithin(300, 200, 1000)).toEqual({ width: 300, height: 200 });
  });
  it('rejects files that only claim to be pictures, and tiny ones', async () => {
    vi.stubGlobal('createImageBitmap', () => Promise.reject(new Error('bad')));
    await expect(decodePhoto(file('image/png'))).rejects.toThrow(PhotoError);
    vi.stubGlobal('createImageBitmap', () => Promise.resolve({ width: 20, height: 20, close() {} }));
    await expect(decodePhoto(file('image/png'))).rejects.toThrow(/too small/);
    await expect(decodePhoto(file('text/plain'))).rejects.toThrow(/JPEG/);
  });
  it('keeps the format the browser really produced', async () => {
    const canvas = { toBlob: (cb: BlobCallback) => cb(new Blob(['ab'], { type: 'image/png' })) } as unknown as HTMLCanvasElement;
    const out = await encodePhoto(canvas, true);
    expect(out).toMatchObject({ kind: 'stored', mime: 'image/png' });
    const broken = { toBlob: (cb: BlobCallback) => cb(null) } as unknown as HTMLCanvasElement;
    await expect(encodePhoto(broken, false)).rejects.toThrow(PhotoError);
  });
});
