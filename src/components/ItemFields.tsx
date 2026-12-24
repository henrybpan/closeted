import { useId } from 'react';
import { CATEGORIES, FORMALITY_LABEL, LEVELS, typesFor, WARMTH_LABEL } from '../domain/catalog';
import { COLORS } from '../domain/color';
import type { CheckedDetails, Draft } from '../domain/draft';
import { DETAIL_LIMIT, NAME_LIMIT } from '../domain/suggest';
import type { CategoryId, Level } from '../domain/types';

const FABRICS = ['Cotton', 'Denim', 'Wool', 'Merino wool', 'Cashmere', 'Linen', 'Silk', 'Leather', 'Suede', 'Corduroy', 'Nylon', 'Polyester', 'Viscose'];
const CURRENCIES = ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'JPY', 'CHF', 'SEK', 'DKK', 'NOK', 'KRW', 'CNY', 'INR'];
const FABRIC_LIMIT = 40;
const LINK_LIMIT = 2048;

interface ItemFieldsProps {
  draft: Draft;
  colorNote: string;
  /** Empty until the wearer has tried to save. */
  problems: { name?: string } & CheckedDetails['problems'];
  onEdit: (part: Partial<Draft>) => void;
  onKind: (category: CategoryId, type: string) => void;
}

export function ItemFields({ draft, colorNote, problems, onEdit, onKind }: ItemFieldsProps) {
  const id = useId();
  const levels = (labels: Record<Level, string>) => LEVELS.map((l) => <option key={l} value={l}>{labels[l]}</option>);
  return (
    <>
      <label className="field">
        <span>Name</span>
        <input value={draft.name} maxLength={NAME_LIMIT} autoComplete="off" aria-invalid={Boolean(problems.name)} aria-describedby={`${id}-name`} onChange={(e) => onEdit({ name: e.target.value })} />
      </label>
      <p className="field-error" id={`${id}-name`}>{problems.name}</p>
      <label className="field">
        <span>Brand</span>
        <input value={draft.brand} maxLength={DETAIL_LIMIT} autoComplete="off" onChange={(e) => onEdit({ brand: e.target.value })} />
      </label>
      <div className="field-pair">
        <label className="field">
          <span>Category</span>
          <select value={draft.category} onChange={(e) => { const c = e.target.value as CategoryId; onKind(c, typesFor(c)[0] ?? ''); }}>
            {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Type</span>
          <select value={draft.type} onChange={(e) => onKind(draft.category, e.target.value)}>
            {typesFor(draft.category).map((t) => <option key={t}>{t}</option>)}
          </select>
        </label>
      </div>
      <fieldset className="swatches">
        <legend>Main colour</legend>
        {COLORS.map((c) => (
          <label key={c.id} title={c.label}>
            <input type="radio" name="color" aria-label={c.label} checked={draft.color === c.id} onChange={() => onEdit({ color: c.id })} />
            <span style={{ backgroundColor: c.hex }} />
          </label>
        ))}
        <p className="hint">{COLORS.find((c) => c.id === draft.color)?.label}{colorNote}</p>
      </fieldset>
      <div className="field-pair">
        <label className="field">
          <span>Shade</span>
          <input value={draft.shade} maxLength={DETAIL_LIMIT} autoComplete="off" placeholder="As the shop calls it" onChange={(e) => onEdit({ shade: e.target.value })} />
        </label>
        <label className="field">
          <span>Fabric</span>
          <input value={draft.fabric} list={`${id}-fabrics`} maxLength={FABRIC_LIMIT} autoComplete="off" onChange={(e) => onEdit({ fabric: e.target.value })} />
          <datalist id={`${id}-fabrics`}>{FABRICS.map((f) => <option key={f} value={f} />)}</datalist>
        </label>
      </div>
      <label className="check">
        <input type="checkbox" checked={draft.patterned} onChange={(e) => onEdit({ patterned: e.target.checked })} />
        <span>It has a pattern</span>
      </label>
      <div className="field-pair">
        <label className="field">
          <span>Warmth</span>
          <select value={draft.warmth} onChange={(e) => onEdit({ warmth: Number(e.target.value) as Level })}>{levels(WARMTH_LABEL)}</select>
        </label>
        <label className="field">
          <span>Dress level</span>
          <select value={draft.formality} onChange={(e) => onEdit({ formality: Number(e.target.value) as Level })}>{levels(FORMALITY_LABEL)}</select>
        </label>
      </div>
      <div className="field-pair">
        <label className="field">
          <span>Price</span>
          <input value={draft.amount} inputMode="decimal" maxLength={14} autoComplete="off" aria-invalid={Boolean(problems.price)} aria-describedby={`${id}-price`} onChange={(e) => onEdit({ amount: e.target.value })} />
        </label>
        <label className="field">
          <span>Currency</span>
          <input value={draft.currency} list={`${id}-currencies`} maxLength={3} autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-describedby={`${id}-price`} onChange={(e) => onEdit({ currency: e.target.value.toUpperCase() })} />
          <datalist id={`${id}-currencies`}>{CURRENCIES.map((c) => <option key={c} value={c} />)}</datalist>
        </label>
      </div>
      <p className="field-error" id={`${id}-price`}>{problems.price}</p>
      <label className="field">
        <span>Shop link</span>
        <input type="url" inputMode="url" value={draft.link} maxLength={LINK_LIMIT} autoComplete="off" autoCapitalize="none" spellCheck={false} aria-invalid={Boolean(problems.link)} aria-describedby={`${id}-link`} onChange={(e) => onEdit({ link: e.target.value })} />
      </label>
      <p className="field-error" id={`${id}-link`}>{problems.link}</p>
      <label className="field">
        <span>Notes</span>
        <textarea rows={3} maxLength={400} value={draft.notes} onChange={(e) => onEdit({ notes: e.target.value })} />
      </label>
    </>
  );
}
