import { useEffect, useRef, useState } from 'react';
import type { ItemImage } from '../domain/types';
import { cropPhoto, decodePhoto, encodePhoto, PhotoError, preparePhoto, type PhotoSettings, type Prepared } from '../lib/photo';
import type { Bounds } from '../lib/pixels';

const START: PhotoSettings = { turns: 0, clean: false, tolerance: 38 };
const PREVIEW_DELAY_MS = 90;
const whole = (canvas: HTMLCanvasElement): Bounds => ({ x: 0, y: 0, width: canvas.width, height: canvas.height });
const messageFor = (error: unknown) => {
  if (error instanceof PhotoError) return error.message;
  console.error('Photo editing failed', error);
  return 'Something went wrong with that photo. Try another one.';
};

export interface PhotoEditorState {
  prepared: Prepared | null;
  crop: Bounds | null;
  settings: PhotoSettings;
  busy: boolean;
  error: string | null;
  choose(file: File): Promise<Prepared | null>;
  adjust(change: Partial<PhotoSettings>): void;
  setCrop(crop: Bounds): void;
  finish(): Promise<ItemImage | null>;
  /** Puts the photo down, as if none had been chosen. */
  clear(): void;
}

export function usePhotoEditor(): PhotoEditorState {
  const [source, setSource] = useState<HTMLCanvasElement | null>(null);
  const [settings, setSettings] = useState(START);
  const [prepared, setPrepared] = useState<Prepared | null>(null);
  const [crop, setCrop] = useState<Bounds | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Photos can arrive from the wearer and from a link at once; only the latest request may change the form.
  const request = useRef(0);

  const show = (result: Prepared) => {
    setPrepared(result);
    setCrop(result.garment ?? whole(result.canvas));
  };

  // Dragging the strength slider fires quickly; only the last position is worked out.
  const [pending, setPending] = useState<PhotoSettings | null>(null);
  useEffect(() => {
    if (!pending || !source) return;
    const timer = setTimeout(() => {
      try {
        show(preparePhoto(source, pending));
        setError(null);
      } catch (problem) {
        setError(messageFor(problem));
      }
      setPending(null);
    }, PREVIEW_DELAY_MS);
    return () => clearTimeout(timer);
  }, [pending, source]);

  return {
    prepared, crop, settings, error, setCrop,
    busy: busy || pending !== null,
    async choose(file) {
      request.current += 1;
      const mine = request.current;
      setBusy(true);
      setError(null);
      try {
        const canvas = await decodePhoto(file);
        if (mine !== request.current) return null;
        const plain = preparePhoto(canvas, START);
        // A plain backdrop is worth clearing straight away; the wearer can turn it off.
        const first = plain.plainBackdrop ? preparePhoto(canvas, { ...START, clean: true }) : plain;
        const cleaned = plain.plainBackdrop && first.problem === null;
        const result = cleaned ? first : plain;
        setPending(null);
        setSource(canvas);
        setSettings({ ...START, clean: cleaned });
        show(result);
        return result;
      } catch (problem) {
        if (mine === request.current) setError(messageFor(problem));
        return null;
      } finally {
        if (mine === request.current) setBusy(false);
      }
    },
    clear() {
      request.current += 1;
      setSource(null);
      setPrepared(null);
      setCrop(null);
      setPending(null);
      setSettings(START);
      setBusy(false);
      setError(null);
    },
    adjust(change) {
      const next = { ...settings, ...change };
      setSettings(next);
      setPending(next);
    },
    async finish() {
      if (!prepared || !crop) return null;
      try {
        return await encodePhoto(cropPhoto(prepared.canvas, crop), settings.clean && prepared.problem === null);
      } catch (problem) {
        setError(messageFor(problem));
        return null;
      }
    },
  };
}
