import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { shoePhoto } from './testing/fixtureShop.js';
import { preparePhoto } from './preparePhoto.js';

const make = (width: number, height: number, alpha = 1) => sharp({ create: { width, height, channels: 4, background: { r: 30, g: 40, b: 90, alpha } } });
const open = async (photo: { data: string }) => sharp(Buffer.from(photo.data, 'base64'));

describe('product photos', () => {
  it('re-encodes a photo small enough to send, without its metadata', async () => {
    const photo = await preparePhoto(await sharp(await shoePhoto()).withExif({ IFD0: { Copyright: 'secret-note' } }).jpeg().toBuffer());
    expect(photo).toMatchObject({ mime: 'image/jpeg', width: 800, height: 1000 });
    expect(Buffer.from(photo.data, 'base64').includes('secret-note')).toBe(false);
    expect((await (await open(photo)).metadata()).format).toBe('jpeg');
  });
  it('reads PNG, WebP, AVIF and GIF, and puts see-through ones on white', async () => {
    for (const format of ['png', 'webp', 'avif', 'gif'] as const) expect((await preparePhoto(await make(300, 200).toFormat(format).toBuffer())).mime).toBe('image/jpeg');
    const { data } = await (await open(await preparePhoto(await make(300, 200, 0).png().toBuffer()))).raw().toBuffer({ resolveWithObject: true });
    expect([...data.subarray(0, 3)]).toEqual([255, 255, 255]);
  });
  it('refuses anything that is not a photo', async () => {
    const jpeg = await make(300, 300).jpeg().toBuffer();
    for (const bytes of [
      Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"/>'), Buffer.from('<?xml version="1.0"?><svg/>'), Buffer.from('<html>'), Buffer.from('%PDF-1.7'), Buffer.alloc(0),
      jpeg.subarray(0, 40), Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.from('<script>alert(1)</script>')]), await make(300, 300).tiff().toBuffer(),
    ]) await expect(preparePhoto(bytes)).rejects.toThrow();
  });
  it('rejects non-raster content even if it contains a WebP marker', async () => {
    const vector = Buffer.from('<svg x="WEBP" width="300" height="300" xmlns="http://www.w3.org/2000/svg" />');
    expect(vector.toString('ascii', 8, 12)).toBe('WEBP');
    await expect(preparePhoto(vector)).rejects.toThrow();
  });
  it('refuses thumbnails and pixel bombs', async () => {
    await expect(preparePhoto(await make(60, 400).png().toBuffer())).rejects.toThrow();
    await expect(preparePhoto(await sharp({ create: { width: 9000, height: 9000, channels: 3, background: '#fff' } }).png().toBuffer())).rejects.toThrow();
  });
});
