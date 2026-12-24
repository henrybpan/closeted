import { useId, useState, type FormEvent } from 'react';
import { validateTrip, type TripErrors, type TripInput } from '../domain/dates';
import type { TempUnit } from '../domain/types';

const presets = (unit: TempUnit): readonly string[] => (unit === 'C'
  ? ['Hot, 30°C', 'Warm, 23°C', 'Mild, 17°C', 'Cool with rain, 12°C', 'Cold, 3°C']
  : ['Hot, 86°F', 'Warm, 74°F', 'Mild, 63°F', 'Cool with rain, 54°F', 'Cold, 37°F']);

interface TripFormProps { initial?: TripInput; unit: TempUnit; onSubmit: (input: TripInput) => void; onCancel?: () => void }

const BLANK: TripInput = { destination: '', start: '', end: '', weather: '', plans: '' };

export function TripForm({ initial = BLANK, unit, onSubmit, onCancel }: TripFormProps) {
  const [input, setInput] = useState<TripInput>({
    destination: initial.destination, start: initial.start, end: initial.end, weather: initial.weather, plans: initial.plans,
  });
  const [tried, setTried] = useState(false);
  const ids = useId();
  const errors: TripErrors = tried ? validateTrip(input) : {};
  const field = (name: keyof TripInput) => ({
    value: input[name],
    'aria-invalid': errors[name] !== undefined,
    'aria-describedby': `${ids}-${name}`,
    onChange: (e: { target: { value: string } }) => setInput((i) => ({ ...i, [name]: e.target.value })),
  });
  const problem = (name: keyof TripInput) => <span className="field-error" id={`${ids}-${name}`}>{errors[name] ?? ''}</span>;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (Object.keys(validateTrip(input)).length === 0) onSubmit({ ...input, destination: input.destination.trim() });
  };

  return (
    <form className="trip-form" onSubmit={submit} noValidate>
      <div className="trip-form-main">
        <div className="field"><label htmlFor={`${ids}-a`}>Where to?</label><input id={`${ids}-a`} className="big" maxLength={60} autoComplete="off" {...field('destination')} />{problem('destination')}</div>
        <div className="field-pair">
          <div className="field"><label htmlFor={`${ids}-b`}>Leaving</label><input id={`${ids}-b`} type="date" {...field('start')} />{problem('start')}</div>
          <div className="field"><label htmlFor={`${ids}-c`}>Coming back</label><input id={`${ids}-c`} type="date" min={input.start || undefined} {...field('end')} />{problem('end')}</div>
        </div>
        <div className="field">
          <label htmlFor={`${ids}-d`}>Expected weather</label>
          <input id={`${ids}-d`} maxLength={120} autoComplete="off" placeholder={unit === 'C' ? '18°C, some rain' : 'Mid 60s, some rain'} {...field('weather')} />
          {problem('weather')}
          <div className="presets" role="group" aria-label="Common weather">
            {presets(unit).map((p) => <button key={p} type="button" className="text-button" onClick={() => setInput((i) => ({ ...i, weather: p }))}>{p}</button>)}
          </div>
        </div>
      </div>
      <div className="trip-form-plans">
        <div className="field">
          <label htmlFor={`${ids}-e`}>Plans</label>
          <textarea id={`${ids}-e`} rows={7} maxLength={1000} placeholder={'Fri: dinner\nSat: museum, drinks\nDay 3: hike'} {...field('plans')} />
          <span className="hint" id={`${ids}-plans`}>One per line. Start with a day to pin it, or leave it off and it goes where there is room.</span>
        </div>
        <div className="actions">
          <button type="submit" className="button">{initial === BLANK ? 'Plan the trip' : 'Update the trip'}</button>
          {onCancel && <button type="button" className="text-button" onClick={onCancel}>Cancel</button>}
        </div>
      </div>
    </form>
  );
}
