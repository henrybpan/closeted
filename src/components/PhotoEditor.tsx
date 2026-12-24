import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { Item } from '../domain/types';
import { CORNERS, moveCorner, type Corner } from '../lib/crop';
import { ACCEPTED_TYPES } from '../lib/photo';
import type { Bounds } from '../lib/pixels';
import { Garment } from './Garment';
import type { PhotoEditorState } from './usePhotoEditor';

const STEP: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const KEY_STEP = 12;
const hasCamera = () => typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;

function CropFrame({ canvas, crop, onChange }: { canvas: HTMLCanvasElement; crop: Bounds; onChange: (crop: Bounds) => void }) {
  const view = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ corner: Corner; x: number; y: number; from: Bounds } | null>(null);

  useEffect(() => {
    const context = view.current?.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(canvas, 0, 0);
  }, [canvas]);

  const percent = (n: number, of: number) => `${(n / of) * 100}%`;
  const onPointerMove = (event: ReactPointerEvent) => {
    const start = drag.current;
    const box = view.current?.getBoundingClientRect();
    if (!start || !box || box.width === 0) return;
    const scale = canvas.width / box.width;
    onChange(moveCorner(start.from, start.corner, (event.clientX - start.x) * scale, (event.clientY - start.y) * scale, canvas.width, canvas.height));
  };

  return (
    <div className="crop">
      <canvas ref={view} width={canvas.width} height={canvas.height} role="img" aria-label="Your photo" />
      <div
        className="crop-box"
        style={{ left: percent(crop.x, canvas.width), top: percent(crop.y, canvas.height), width: percent(crop.width, canvas.width), height: percent(crop.height, canvas.height) }}
      >
        {CORNERS.map((corner) => (
          <button
            key={corner} type="button" className={`crop-handle at-${corner.replace(' ', '-')}`}
            aria-label={`Crop ${corner} corner. Use the arrow keys to move it.`}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { corner, x: e.clientX, y: e.clientY, from: crop }; }}
            onPointerMove={onPointerMove}
            onPointerUp={() => { drag.current = null; }}
            onPointerCancel={() => { drag.current = null; }}
            onKeyDown={(e) => {
              const step = STEP[e.key];
              if (!step) return;
              e.preventDefault();
              onChange(moveCorner(crop, corner, step[0] * KEY_STEP, step[1] * KEY_STEP, canvas.width, canvas.height));
            }}
          />
        ))}
      </div>
    </div>
  );
}

interface PhotoEditorProps { editor: PhotoEditorState; current?: Item; missing: boolean; onFile: (file: File) => void }

export function PhotoEditor({ editor, current, missing, onFile }: PhotoEditorProps) {
  const [over, setOver] = useState(false);
  const { prepared, crop, settings, busy, error } = editor;
  const pick = (files: FileList | null) => {
    const file = files?.[0];
    if (file) onFile(file);
  };
  const problem = error ?? (missing ? 'Add a photo of the piece.' : null);

  return (
    <div className="photo">
      <div
        className={`photo-stage${over ? ' is-over' : ''}${prepared ? ' has-photo' : ''}`}
        aria-busy={busy}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files); }}
      >
        {prepared && crop ? <CropFrame canvas={prepared.canvas} crop={crop} onChange={editor.setCrop} />
          : current ? <Garment item={current} />
          : <p>{busy ? 'Opening your photo' : 'Lay the piece flat on a plain sheet, or hang it on a plain wall, and shoot it straight on.'}</p>}
      </div>
      {problem && <p className="field-error" role="alert">{problem}</p>}
      {prepared?.problem && <p className="field-error" role="status">{prepared.problem}</p>}

      <div className="photo-sources">
        <label className="button button-quiet">
          {prepared || current ? 'Choose another photo' : 'Choose a photo'}
          <input type="file" aria-label="Choose a photo" accept={ACCEPTED_TYPES.join(',')} onChange={(e) => { pick(e.target.files); e.target.value = ''; }} />
        </label>
        {hasCamera() && (
          <label className="button button-quiet">
            Take a photo
            <input type="file" accept="image/*" capture="environment" onChange={(e) => { pick(e.target.files); e.target.value = ''; }} />
          </label>
        )}
        {prepared && <button type="button" className="text-button" onClick={() => editor.adjust({ turns: (settings.turns + 1) % 4 })}>Turn</button>}
      </div>

      {prepared && (
        <div className="photo-clean">
          <label className="check">
            <input type="checkbox" checked={settings.clean} onChange={(e) => editor.adjust({ clean: e.target.checked })} />
            <span>Clear a plain background</span>
          </label>
          {settings.clean && (
            <label className="range">
              <span>Strength</span>
              <input type="range" min={10} max={110} step={2} value={settings.tolerance} onChange={(e) => editor.adjust({ tolerance: Number(e.target.value) })} />
            </label>
          )}
          <p className="hint">Drag the corners to crop. Photos are edited on this device and never uploaded.</p>
        </div>
      )}
    </div>
  );
}
