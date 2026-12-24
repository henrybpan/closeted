import { startTransition, useOptimistic, useState } from 'react';
import { ConfirmDialog, Dialog } from '../components/Dialog';
import { Flatlay, Garment } from '../components/Garment';
import { LookBoard } from '../components/LookBoard';
import { eachDay, formatDay, formatRange } from '../domain/dates';
import { explainLook } from '../domain/explain';
import { briefForPlan, checklist, replaceEntryPieces } from '../domain/packing';
import { capitalise } from '../domain/text';
import { resolvePieces } from '../domain/stylist';
import type { Trip, TripEntry } from '../domain/types';
import { useWardrobe } from '../state/wardrobe';

function DayDialog({ trip, entry, onClose }: { trip: Trip; entry: TripEntry; onClose: () => void }) {
  const { items, updateTrip } = useWardrobe();
  const brief = briefForPlan(entry.label, trip.weather, items, trip.unit);
  const empty = Object.keys(resolvePieces(entry.pieces, items)).length === 0;
  return (
    <Dialog title={`${entry.label}, ${formatDay(entry.date)}`} onClose={onClose}>
      <div className="day-dialog">
        <LookBoard
          pieces={entry.pieces} items={items} brief={brief}
          onChange={(pieces) => void updateTrip(trip.id, (t) => replaceEntryPieces(t, entry.id, pieces, explainLook(resolvePieces(pieces, items), brief).reasons))}
        />
        <div className="look-text">
          {empty ? <p>Nothing in your closet suits this yet. Add pieces, then update the trip.</p> : entry.reasons.map((r) => <p key={r}>{r}</p>)}
          <p className="hint">Press a piece to swap it. Your packing list follows.</p>
        </div>
      </div>
    </Dialog>
  );
}

// React can replay an optimistic action against the just-saved list.
function setPacked(ticked: string[], { id, checked }: { id: string; checked: boolean }): string[] {
  if (ticked.includes(id) === checked) return ticked;
  return checked ? [...ticked, id] : ticked.filter((x) => x !== id);
}

function PackingList({ trip }: { trip: Trip }) {
  const { items, updateTrip } = useWardrobe();
  const groups = checklist(trip, items);
  const rows = groups.flatMap((g) => g.rows);
  // Ticks show at once and fall back by themselves if the save fails.
  const [ticked, tickNow] = useOptimistic(trip.ticked, setPacked);
  const packed = rows.filter((r) => ticked.includes(r.id)).length;
  const toggle = (id: string, checked: boolean) => startTransition(async () => {
    const action = { id, checked };
    tickNow(action);
    await updateTrip(trip.id, (t) => ({ ...t, ticked: setPacked(t.ticked, action) }));
  });
  return (
    <section className="packing-list" aria-labelledby="packing-title">
      <div className="packing-head">
        <h3 id="packing-title">Packing list</h3>
        <p role="status">{packed} of {rows.length} packed</p>
        <progress value={packed} max={rows.length} aria-label="Packed" />
      </div>
      <div className="packing-groups">
        {groups.map((group) => (
          <fieldset key={group.id}>
            <legend>{group.label}</legend>
            {group.rows.map((row) => (
              <label key={row.id} className="pack-row">
                <input type="checkbox" checked={ticked.includes(row.id)} onChange={(e) => toggle(row.id, e.currentTarget.checked)} />
                {row.item && <Garment item={row.item} alt="" />}
                <span className="pack-name">{row.label}</span>
                {row.detail && <span className="meta">{row.detail}</span>}
              </label>
            ))}
          </fieldset>
        ))}
      </div>
    </section>
  );
}

export function TripDetail({ trip, onEdit, onDeleted }: { trip: Trip; onEdit: () => void; onDeleted: () => void }) {
  const { items, deleteTrip } = useWardrobe();
  const [openId, setOpenId] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const open = trip.entries.find((e) => e.id === openId);
  return (
    <div className="trip">
      <header className="trip-head">
        <h2>{trip.destination}</h2>
        <p>{formatRange(trip.start, trip.end)}. {capitalise(trip.weather.trim().replace(/\.$/, ''))}.</p>
        <div className="actions">
          <button type="button" className="text-button" onClick={onEdit}>Edit trip</button>
          <button type="button" className="text-button" onClick={() => setAsking(true)}>Delete trip</button>
        </div>
      </header>
      <ol className="days">
        {eachDay(trip.start, trip.end).map((date) => (
          <li key={date}>
            <h3><span className="peg" aria-hidden="true" />{formatDay(date)}</h3>
            <div>
              {trip.entries.filter((e) => e.date === date).map((entry) => (
                <button key={entry.id} type="button" aria-label={`${formatDay(date)}: ${entry.label}`} onClick={() => setOpenId(entry.id)}>
                  <Flatlay pieces={entry.pieces} items={items} decorative />
                  <span>{entry.label}</span>
                </button>
              ))}
            </div>
          </li>
        ))}
      </ol>
      <PackingList trip={trip} />
      {open && <DayDialog trip={trip} entry={open} onClose={() => setOpenId(null)} />}
      {asking && (
        <ConfirmDialog title={`Delete ${trip.destination}?`} confirm="Delete this trip" onCancel={() => setAsking(false)}
          onConfirm={async () => { setAsking(false); if (await deleteTrip(trip.id)) onDeleted(); }}>
          The outfits and packing list go with it. Your closet stays as it is.
        </ConfirmDialog>
      )}
    </div>
  );
}
