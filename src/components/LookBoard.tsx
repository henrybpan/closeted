import { useState } from 'react';
import type { Brief } from '../domain/brief';
import { OPTIONAL_SLOTS, slotOf, SLOT_LABEL, SLOT_PLURAL } from '../domain/catalog';
import { isPullover, type Outfit } from '../domain/scoring';
import { alternatives, replacePiece, resolvePieces } from '../domain/stylist';
import type { Item, Pieces, Slot } from '../domain/types';
import { columnsOf, Garment } from './Garment';

interface LookBoardProps {
  pieces: Pieces;
  items: readonly Item[];
  brief: Brief;
  onChange: (pieces: Pieces) => void;
  held?: Pieces;
  onToggleHold?: (slot: Slot, id: string) => void;
}

const TRAY_LIMIT = 12;

function missingSlots(outfit: Outfit): Slot[] {
  const wanted: Slot[] = ['outer', 'layer', ...(outfit.dress ? [] : (['top', 'bottom'] as const)), 'shoes', 'accessory'];
  return wanted.filter((slot) => !outfit[slot]);
}

function canLeaveOut(slot: Slot, outfit: Outfit): boolean {
  if (slot === 'layer') return Boolean(outfit.top ?? outfit.dress);
  if (slot === 'top') return outfit.layer !== undefined && isPullover(outfit.layer);
  return OPTIONAL_SLOTS.includes(slot);
}

/** An editable look: press a peg to hold a piece, press the piece to swap it. */
export function LookBoard({ pieces, items, brief, onChange, held = {}, onToggleHold }: LookBoardProps) {
  const [open, setOpen] = useState<Slot | null>(null);
  const outfit = resolvePieces(pieces, items);
  const columns = columnsOf(outfit);
  const addable = missingSlots(outfit).filter((slot) => items.some((i) => slotOf(i) === slot));
  const current = open ? outfit[open] : undefined;
  const choices = open ? alternatives(items, pieces, open, brief).slice(0, TRAY_LIMIT) : [];

  const change = (slot: Slot, id: string | null) => {
    onChange(replacePiece(pieces, slot, id));
    setOpen(null);
  };

  return (
    <div className="board" onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); setOpen(null); } }}>
      <div className="board-pieces">
        {columns.map((column, index) => (
          <div key={index} className="board-column">
            {column.map((item) => {
              const slot = slotOf(item);
              const isHeld = held[slot] === item.id;
              return (
                <div key={item.id} className={`tile is-${item.category}${isHeld ? ' is-held' : ''}${open === slot ? ' is-open' : ''}`}>
                  {onToggleHold && (
                    <button type="button" className="peg-button" aria-label={`Hold ${item.name}`} aria-pressed={isHeld} onClick={() => onToggleHold(slot, item.id)}>
                      <span className="peg" />
                    </button>
                  )}
                  <button type="button" className="tile-swap" aria-label={`Swap ${item.name}`} aria-expanded={open === slot} onClick={() => setOpen(open === slot ? null : slot)}>
                    <Garment item={item} alt="" eager />
                    <span className="tile-name">{item.name}</span>
                    <span className="tile-hint" aria-hidden="true">{isHeld ? 'Held' : 'Swap'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {open ? (
        <div className="tray" role="group" aria-label={`${current ? 'Other' : 'Choose'} ${SLOT_PLURAL[open]}`}>
          <div className="tray-head">
            <span>{choices.length ? `${current ? 'Other' : 'Choose'} ${SLOT_PLURAL[open]}, best match first` : `No other ${SLOT_PLURAL[open]} in your closet`}</span>
            {current && canLeaveOut(open, outfit) && <button type="button" className="text-button" onClick={() => change(open, null)}>Leave out</button>}
            <button type="button" className="text-button" onClick={() => setOpen(null)}>Done</button>
          </div>
          {choices.length > 0 && (
            <div className="tray-row">
              {choices.map((item) => (
                <button key={item.id} type="button" aria-label={`Wear ${item.name}`} onClick={() => change(open, item.id)}>
                  <Garment item={item} alt="" eager />
                  <span>{item.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : addable.length > 0 && (
        <p className="board-add">
          {addable.map((slot) => (
            <button key={slot} type="button" className="text-button" onClick={() => setOpen(slot)}>Add {SLOT_LABEL[slot]}</button>
          ))}
        </p>
      )}
    </div>
  );
}
