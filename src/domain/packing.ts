import { parseBrief, type Brief } from './brief';
import { CATEGORIES } from './catalog';
import { eachDay, formatDay, weekday, type TripInput } from './dates';
import { suggestLooks } from './stylist';
import { capitalise, count } from './text';
import type { Item, Pieces, TempUnit, Trip, TripEntry } from './types';

export type { TripInput } from './dates';

export interface PlannedDay { date: string; label: string }

const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const MARKER = String.raw`(?:day\s*\d{1,2}|(?:sun|mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?)(?:day)?|\d{1,2}\/\d{1,2})`;
const LEADING = new RegExp(String.raw`^(${MARKER})\b\s*[:\-–,]?\s*`, 'i');
const TRAILING = new RegExp(String.raw`\s+(?:on\s+)?(${MARKER})$`, 'i');

function resolveMarker(marker: string, days: readonly string[]): string | null {
  const text = marker.toLowerCase();
  const nth = /^day\s*(\d+)/.exec(text);
  if (nth) return days[Number(nth[1]) - 1] ?? null;
  const date = /^(\d+)\/(\d+)$/.exec(text);
  if (date) {
    const pad = (n: string) => n.padStart(2, '0');
    const [a, b] = [pad(date[1]!), pad(date[2]!)];
    return days.find((d) => d.endsWith(`-${a}-${b}`)) ?? days.find((d) => d.endsWith(`-${b}-${a}`)) ?? null;
  }
  const index = WEEKDAYS.indexOf(text.slice(0, 3));
  return days.find((d) => weekday(d) === index) ?? null;
}

const context = { unit: 'F' as TempUnit, items: [] };
const readPlan = (label: string): Brief => parseBrief(label, context);

/** Commas separate plans, unless the next part only describes the one before ("walk, 25 degrees"). */
function splitLine(line: string): string[] {
  return line.split(',').map((p) => p.trim()).filter(Boolean).reduce<string[]>((parts, part) => {
    const standsAlone = LEADING.test(part) || TRAILING.test(part) || readPlan(part).occasion !== 'everyday';
    const previous = parts.at(-1);
    return previous && (!standsAlone || LEADING.exec(previous)?.[0].trim() === previous)
      ? [...parts.slice(0, -1), `${previous}, ${part}`] : [...parts, part];
  }, []);
}

interface RawPlan { date: string | null; label: string }

function readLine(line: string, days: readonly string[]): RawPlan[] {
  let inherited: string | null = null;
  return splitLine(line).flatMap((part) => {
    const lead = LEADING.exec(part);
    const trail = lead ? null : TRAILING.exec(part);
    const label = part.replace(LEADING, '').replace(TRAILING, '').trim();
    const marker = lead?.[1] ?? trail?.[1];
    const date = marker ? resolveMarker(marker, days) : inherited;
    if (lead) inherited = date;
    return label ? [{ date, label: capitalise(label) }] : [];
  });
}

/** Turns free-text plans into one or more entries for every day of the trip. */
export function parsePlans(text: string, days: readonly string[]): PlannedDay[] {
  const first = days[0];
  const last = days.at(-1);
  if (!first || !last) return [];
  const raw = text.split(/[\n;]/).flatMap((line) => readLine(line.trim(), days));
  const isTravel = (date: string) => raw.some((p) => p.date === date && readPlan(p.label).occasion === 'travel');
  const travels = days.length > 1;
  const pinned = raw.flatMap((p) => (p.date ? [{ date: p.date, label: p.label }] : []));
  const middle = days.length > 2 ? days.slice(1, -1) : days;

  const spread = raw.filter((p) => p.date === null).reduce<PlannedDay[]>((all, plan) => {
    const load = (d: string) => all.filter((p) => p.date === d).length;
    const lightest = middle.reduce((best, d) => (load(d) < load(best) ? d : best), middle[0]!);
    return [...all, { date: lightest, label: plan.label }];
  }, pinned);

  return days.flatMap((date) => {
    const own = spread.filter((p) => p.date === date);
    const evening = (p: PlannedDay) => Number(readPlan(p.label).evening);
    const sorted = [...own].sort((a, b) => evening(a) - evening(b));
    const needsTravel = travels && (date === first || date === last) && !isTravel(date);
    return [
      ...(needsTravel && date === first ? [{ date, label: 'Travel there' }] : []),
      ...sorted,
      ...(needsTravel && date === last ? [{ date, label: 'Travel home' }] : []),
      ...(!needsTravel && sorted.length === 0 ? [{ date, label: 'Day out' }] : []),
    ];
  });
}

/** Rewards what is already in the bag, and rests tops that were just worn. */
function packingBias(items: readonly Item[], worn: readonly { date: string; pieces: Pieces }[], date: string): Map<string, number> {
  const pairs = new Set(worn.map((w) => w.pieces.shoes).filter(Boolean)).size;
  return new Map(items.map((item) => {
    const wears = worn.filter((w) => Object.values(w.pieces).includes(item.id));
    if (wears.length === 0) return [item.id, item.category === 'shoes' && pairs >= 2 ? -25 : 0];
    if (item.category === 'tops') return [item.id, wears.length >= 2 ? -30 : wears.some((w) => w.date === date) ? -14 : -6];
    const reward = { shoes: 8, outerwear: 14, bottoms: 8, knitwear: 8, dresses: -8, accessories: 0 }[item.category];
    return [item.id, item.category === 'bottoms' && wears.length >= 4 ? -8 : reward];
  }));
}

export interface TripPlan { entries: TripEntry[]; caveats: string[] }

export function briefForPlan(label: string, weather: string, items: readonly Item[], unit: TempUnit): Brief {
  const plan = parseBrief(label, { unit, items });
  const outlook = parseBrief(weather, { unit, items });
  return {
    ...plan,
    text: plan.tempGiven ? label : `${label}, ${weather.trim()}`,
    ...(plan.tempGiven ? {} : { tempF: outlook.tempF, tempGiven: outlook.tempGiven }),
    rain: plan.rain || outlook.rain,
    snow: plan.snow || outlook.snow,
  };
}

export function buildTrip(input: TripInput, items: readonly Item[], unit: TempUnit, seed = 1): TripPlan {
  const plans = parsePlans(input.plans, eachDay(input.start, input.end));
  return plans.reduce<TripPlan>((trip, { date, label }, index) => {
    const brief = briefForPlan(label, input.weather, items, unit);
    const { looks, caveats } = suggestLooks(items, brief, {
      count: 1, seed: seed * 100 + index,
      seen: trip.entries.map((e) => e.pieces),
      bias: packingBias(items, trip.entries, date),
    });
    // The packing list already adds an umbrella, so that note is left out below.
    const look = looks[0];
    const entry: TripEntry = {
      id: `${date}-${index}`, date, label, brief: brief.text, pieces: look?.pieces ?? {}, reasons: look?.reasons ?? [],
    };
    return { entries: [...trip.entries, entry], caveats: [...new Set([...trip.caveats, ...caveats.filter((c) => !c.includes('umbrella'))])] };
  }, { entries: [], caveats: [] });
}

export const replaceEntryPieces = (trip: Trip, entryId: string, pieces: Pieces, reasons: string[]): Trip => ({
  ...trip,
  entries: trip.entries.map((e) => (e.id === entryId ? { ...e, pieces, reasons } : e)),
});

export interface ChecklistRow { id: string; label: string; detail: string; item?: Item }
export interface ChecklistGroup { id: string; label: string; rows: ChecklistRow[] }

function extras(trip: Trip): ChecklistRow[] {
  const days = eachDay(trip.start, trip.end).length;
  const briefs = trip.entries.map((e) => briefForPlan(e.label, trip.weather, [], 'F'));
  const weather = parseBrief(trip.weather, context);
  const swims = briefs.some((b) => b.occasion === 'beach');
  const row = (id: string, label: string, detail = '') => ({ id: `extra:${id}`, label, detail });
  return [
    row('underwear', `Underwear × ${days + 1}`, 'One spare'),
    row('socks', `Socks × ${days + 1}`, 'One spare'),
    row('sleepwear', 'Sleepwear'),
    row('toiletries', 'Toiletries'),
    row('charger', 'Phone charger'),
    ...(briefs.some((b) => b.rain) || weather.rain ? [row('umbrella', 'Umbrella', 'Rain expected')] : []),
    ...(swims ? [row('swimwear', 'Swimwear', 'For the water')] : []),
    ...(swims || /\b(hot|sunny|summer)\b/i.test(trip.weather) ? [row('sunscreen', 'Sunscreen')] : []),
  ];
}

/** Every piece the trip needs, once, grouped like the closet. */
export function checklist(trip: Trip, items: readonly Item[]): ChecklistGroup[] {
  const wears = (id: string) => trip.entries.filter((e) => Object.values(e.pieces).includes(id));
  const groups = CATEGORIES.map(({ id, label }) => ({
    id, label,
    rows: items.filter((i) => i.category === id).flatMap((item) => {
      const used = wears(item.id);
      if (used.length === 0) return [];
      const detail = used.length === 1 ? `${formatDay(used[0]!.date).split(',')[0]}, ${used[0]!.label.toLowerCase()}` : `Worn ${count(used.length, 'time')}`;
      return [{ id: item.id, label: item.name, detail, item }];
    }),
  })).filter((g) => g.rows.length > 0);
  return [...groups, { id: 'extras', label: 'Not in your closet', rows: extras(trip) }];
}
