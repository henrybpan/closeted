import { useState } from 'react';
import type { TripInput } from '../domain/dates';
import { buildTrip } from '../domain/packing';
import type { Trip } from '../domain/types';
import { newId } from '../lib/id';
import { useNotify } from '../state/notify';
import { useWardrobe } from '../state/wardrobe';
import { TripDetail } from './TripDetail';
import { TripForm } from './TripForm';

type Mode = { kind: 'show'; id: string | null } | { kind: 'new' } | { kind: 'edit'; id: string };

export function PackingView() {
  const { items, trips, prefs, saveTrip } = useWardrobe();
  const notify = useNotify();
  const [mode, setMode] = useState<Mode>({ kind: 'show', id: null });
  const chosen = mode.kind === 'new' ? undefined : trips.find((t) => t.id === mode.id) ?? trips[0];
  const showForm = !chosen || mode.kind === 'edit';

  const plan = async (input: TripInput, existing?: Trip) => {
    const unit = existing?.unit ?? prefs.unit;
    const { entries, caveats } = buildTrip(input, items, unit, existing ? Date.now() % 1000 : 1);
    const trip: Trip = {
      ...input, unit, entries, id: existing?.id ?? newId(), ticked: existing?.ticked ?? [], createdAt: existing?.createdAt ?? Date.now(),
    };
    if (!(await saveTrip(trip))) return;
    setMode({ kind: 'show', id: trip.id });
    if (caveats[0]) notify(caveats[0]);
  };

  return (
    <>
      <div className="packing-top">
        <h1 className="page-title" tabIndex={-1}>Packing</h1>
        {trips.length > 0 && (
          <div className="trip-tabs" role="group" aria-label="Trips">
            {trips.map((t) => <button key={t.id} type="button" aria-pressed={chosen?.id === t.id} onClick={() => setMode({ kind: 'show', id: t.id })}>{t.destination}</button>)}
            <button type="button" aria-pressed={mode.kind === 'new'} onClick={() => setMode({ kind: 'new' })}>New trip</button>
          </div>
        )}
      </div>
      {showForm ? (
        <>
          <p className="lede">{chosen ? 'Updating picks fresh outfits for every day. Anything already ticked stays ticked.' : 'Describe the trip and get an outfit for each plan, using as few pieces as will do the job.'}</p>
          <TripForm
            key={chosen?.id ?? 'new'} initial={chosen} unit={chosen?.unit ?? prefs.unit} onSubmit={(input) => void plan(input, chosen)}
            onCancel={trips.length ? () => setMode({ kind: 'show', id: chosen?.id ?? null }) : undefined}
          />
        </>
      ) : <TripDetail key={chosen.id} trip={chosen} onEdit={() => setMode({ kind: 'edit', id: chosen.id })} onDeleted={() => setMode({ kind: 'show', id: null })} />}
    </>
  );
}
