import type { ItemImage } from '../domain/types';

const urls = new WeakMap<ItemImage, string>();

export function imageUrl(image: ItemImage): string {
  if (image.kind === 'url') return image.url;
  const known = urls.get(image);
  if (known) return known;
  const url = URL.createObjectURL(new Blob([image.bytes], { type: image.mime }));
  urls.set(image, url);
  return url;
}

/** Frees the memory held for a stored photo that is no longer shown. */
export function releaseImage(image: ItemImage): void {
  const url = urls.get(image);
  if (!url) return;
  URL.revokeObjectURL(url);
  urls.delete(image);
}
