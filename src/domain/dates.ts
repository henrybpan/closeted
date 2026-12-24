export const MAX_TRIP_DAYS = 21;
const DAY_MS = 86_400_000;

/** Dates are plain YYYY-MM-DD strings; all maths is in UTC so clocks changing cannot shift a day. */
const toUtc = (date: string): number | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const ms = Date.parse(`${date}T00:00:00Z`);
  return Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== date ? null : ms;
};

export function eachDay(start: string, end: string): string[] {
  const [a, b] = [toUtc(start), toUtc(end)];
  if (a === null || b === null || b < a || b - a >= MAX_TRIP_DAYS * DAY_MS) return [];
  return Array.from({ length: Math.round((b - a) / DAY_MS) + 1 }, (_, i) => new Date(a + i * DAY_MS).toISOString().slice(0, 10));
}

const format = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));

export const formatDay = (date: string): string => format(date, { weekday: 'short', month: 'short', day: 'numeric' });
export const formatRange = (start: string, end: string): string =>
  start === end ? formatDay(start) : `${format(start, { month: 'short', day: 'numeric' })} to ${format(end, { month: 'short', day: 'numeric', year: 'numeric' })}`;
/** 0 for Sunday. */
export const weekday = (date: string): number => new Date(`${date}T00:00:00Z`).getUTCDay();

export interface TripInput {
  destination: string;
  start: string;
  end: string;
  weather: string;
  plans: string;
}
export type TripErrors = Partial<Record<keyof TripInput, string>>;

export function validateTrip({ destination, start, end, weather }: TripInput): TripErrors {
  const [a, b] = [toUtc(start), toUtc(end)];
  const endError = b === null ? 'Choose the day you come back.'
    : a !== null && b < a ? 'The return date is before you leave.'
    : a !== null && b - a >= MAX_TRIP_DAYS * DAY_MS ? `Trips can be up to ${MAX_TRIP_DAYS} days.` : null;
  return {
    ...(destination.trim() ? {} : { destination: 'Add where you are going.' }),
    ...(a === null ? { start: 'Choose the day you leave.' } : {}),
    ...(endError ? { end: endError } : {}),
    ...(weather.trim() ? {} : { weather: 'Add the weather you expect, such as "mid 60s, some rain".' }),
  };
}
