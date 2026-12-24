import { useRef, useState, type FormEvent } from 'react';
import { siteOf } from '../../shared/productLink.js';
import { readDetails, type Draft } from '../domain/draft';
import { suggest } from '../domain/suggest';
import { joinList } from '../domain/text';
import type { CategoryId, Item } from '../domain/types';
import { newId } from '../lib/id';
import type { Imported } from '../lib/importProduct';
import { useNotify } from '../state/notify';
import { useWardrobe } from '../state/wardrobe';
import { Dialog } from './Dialog';
import { ItemFields } from './ItemFields';
import { LinkImport } from './LinkImport';
import { PhotoEditor } from './PhotoEditor';
import { useDraft } from './useDraft';
import { usePhotoEditor } from './usePhotoEditor';

const COLOR_NOTE = { start: '', wearer: '', photo: ', read from the photo', link: ', matched to the shade' } as const;

export function ItemEditor({ item, onDone, onCancel }: { item?: Item; onDone: () => void; onCancel: () => void }) {
  const { saveItem } = useWardrobe();
  const notify = useNotify();
  const photo = usePhotoEditor();
  const [{ draft, colorFrom }, update] = useDraft(item);
  const [dirty, setDirty] = useState(false);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [leaving, setLeaving] = useState(false);
  // Read after waiting for an import, so it has to be the latest value rather than the one at the start.
  const photoFrom = useRef<'wearer' | 'link' | null>(null);

  const edit = (part: Partial<Draft>) => { update({ do: 'edit', part }); setDirty(true); };
  const chooseKind = (category: CategoryId, type: string) => { update({ do: 'kind', category, type }); setDirty(true); };
  const chooseFile = async (file: File) => {
    const before = photoFrom.current;
    photoFrom.current = 'wearer';
    const result = await photo.choose(file);
    if (!result) { photoFrom.current = before; return; }
    setDirty(true);
    update({ do: 'photo', color: result.color });
  };

  const fillFrom = async ({ facts, photo: file, capturedOn }: Imported): Promise<string> => {
    const { fields, missing } = suggest(facts);
    if (photoFrom.current === 'link') {
      photo.clear();
      photoFrom.current = null;
      update({ do: 'photo', color: null });
    }
    update({ do: 'import', fields });
    setDirty(true);
    const opened = file && photoFrom.current === null ? await photo.choose(file) : null;
    if (opened) {
      photoFrom.current = 'link';
      update({ do: 'photo', color: opened.color });
    }
    const isOwnPhoto = photoFrom.current === 'wearer';
    const gaps = [...missing.filter((gap) => gap !== 'colour' || !(opened?.color || isOwnPhoto)), ...(photoFrom.current ? [] : ['photo'])];
    return [
      capturedOn ? `Using a saved listing from ${siteOf(facts.sourceUrl)} dated ${capturedOn}. The price may have changed.`
        : `Filled in from ${siteOf(facts.sourceUrl)}.`,
      ...(gaps.length ? [`The page did not give a ${joinList(gaps)}, so add what you can.`] : []),
      ...(isOwnPhoto ? ['Your own photo was kept.'] : []),
      `Check the details before you save${fields.warmth ? '; warmth and dress level are estimates' : ''}.`,
    ].join(' ');
  };

  const name = draft.name.trim();
  const noPhoto = !item && !photo.prepared;
  const { details, problems } = readDetails(draft);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (!name || noPhoto || problems.price || problems.link || photo.busy || saving || importing) return;
    setSaving(true);
    const image = photo.prepared ? await photo.finish() : item?.image;
    const now = Date.now();
    const { category, type, color, warmth, formality, patterned } = draft;
    const saved = image && await saveItem({
      name, category, type, color, warmth, formality, patterned, fabric: draft.fabric.trim(), notes: draft.notes.trim(), image, ...details,
      // Retain the ID used by saved outfits, but never bulk-remove the wearer's edits.
      id: item?.id ?? newId(), source: 'personal', createdAt: item?.createdAt ?? now, updatedAt: now,
    });
    setSaving(false);
    if (!saved) return;
    notify(item ? `${name} updated.` : `${name} is in your closet.`);
    onDone();
  };

  return (
    <Dialog title={item ? 'Edit piece' : 'Add a piece'} dismissable={false} onClose={() => (dirty ? setLeaving(true) : onCancel())}>
      {leaving && (
        <div className="leave-bar" role="alert">
          <span>Leave without saving?</span>
          <button type="button" className="text-button" onClick={onCancel}>Discard</button>
          <button type="button" className="text-button" onClick={() => setLeaving(false)}>Keep editing</button>
        </div>
      )}
      {!item && <LinkImport onImported={fillFrom} onFailed={(link) => { update({ do: 'keepLink', link }); setDirty(true); }} onBusy={setImporting} />}
      <form className="editor" onSubmit={submit} noValidate>
        <PhotoEditor editor={photo} current={item} missing={tried && noPhoto} onFile={chooseFile} />
        <div className="fields">
          <ItemFields draft={draft} colorNote={COLOR_NOTE[colorFrom]} problems={tried ? { ...problems, ...(name ? {} : { name: 'Give it a name.' }) } : {}} onEdit={edit} onKind={chooseKind} />
          <div className="actions">
            <button type="submit" className="button" disabled={saving || importing}>{saving ? 'Saving' : item ? 'Save changes' : 'Add to closet'}</button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
