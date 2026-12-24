import { describe, expect, it } from 'vitest';
import { eachDay, formatDay, validateTrip } from './dates';
import { buildTrip, checklist, parsePlans, replaceEntryPieces, type TripInput } from './packing';
import { SAMPLE_ITEMS } from './samples';

const input: TripInput = {
  destination: 'Lisbon', start: '2027-04-02', end: '2027-04-05', weather: 'mid 60s, some rain',
  plans: 'Fri: dinner\nSunday: hike\nmuseum',
};

describe('dates', () => {
  it('lists days inclusively across daylight saving', () => {
    expect(eachDay('2027-03-13', '2027-03-15')).toEqual(['2027-03-13', '2027-03-14', '2027-03-15']);
    expect(formatDay('2027-04-02')).toBe('Fri, Apr 2');
  });
  it('limits date expansion to 21 inclusive days', () => {
    expect(eachDay(input.start, '2027-04-22')).toHaveLength(21);
    expect(eachDay(input.start, '2027-04-23')).toEqual([]);
    expect(validateTrip({ ...input, end: '9999-12-31' }).end).toMatch(/21 days/);
  });
  it('validates a trip', () => {
    expect(validateTrip(input)).toEqual({});
    expect(validateTrip({ ...input, destination: ' ' })).toHaveProperty('destination');
    expect(validateTrip({ ...input, end: '2027-04-01' })).toHaveProperty('end');
    expect(validateTrip({ ...input, end: '2027-06-01' })).toHaveProperty('end');
    expect(validateTrip({ ...input, start: '' })).toHaveProperty('start');
    expect(validateTrip({ ...input, weather: '' })).toHaveProperty('weather');
    expect(validateTrip({ ...input, start: '2027-02-31' })).toHaveProperty('start');
  });
});

describe('parsePlans', () => {
  const days = eachDay(input.start, input.end); // Fri..Mon
  it('pins named days and spreads the rest', () => {
    const got = parsePlans(input.plans, days);
    expect(got.map((p) => [p.date, p.label])).toEqual([
      ['2027-04-02', 'Travel there'], ['2027-04-02', 'Dinner'],
      ['2027-04-03', 'Museum'], ['2027-04-04', 'Hike'], ['2027-04-05', 'Travel home'],
    ]);
  });
  it('understands "Day 2", dates, commas and trailing weekdays', () => {
    const got = parsePlans('Day 2: work meeting, 4/4 beach; dinner Monday', days);
    const at = (d: string) => got.filter((p) => p.date === d).map((p) => p.label);
    expect(at('2027-04-03')).toEqual(['Work meeting']);
    expect(at('2027-04-04')).toEqual(['Beach']);
    expect(at('2027-04-05')).toEqual(['Dinner', 'Travel home']);
  });
  it('fills a trip with no plans', () => {
    expect(parsePlans('', days).map((p) => p.label)).toEqual(['Travel there', 'Day out', 'Day out', 'Travel home']);
    expect(parsePlans('', ['2027-04-02']).map((p) => p.label)).toEqual(['Day out']);
  });
  it('keeps plans that fall outside the trip instead of dropping them', () => {
    expect(parsePlans('Wednesday: opera', days).some((p) => p.label === 'Opera')).toBe(true);
    expect(parsePlans('Day 9: opera', days).some((p) => p.label === 'Opera')).toBe(true);
  });
});

describe('buildTrip', () => {
  const { entries } = buildTrip(input, SAMPLE_ITEMS, 'F');
  it('dresses every plan', () => {
    expect(entries).toHaveLength(5);
    expect(entries.every((e) => e.pieces.shoes && e.reasons.length > 0)).toBe(true);
  });
  it('packs light by re-wearing', () => {
    const shoes = new Set(entries.map((e) => e.pieces.shoes));
    const outer = new Set(entries.map((e) => e.pieces.outer).filter(Boolean));
    expect(shoes.size).toBeLessThanOrEqual(3);
    expect(outer.size).toBeLessThanOrEqual(2);
  });
  it('lets one plan carry its own weather', () => {
    const trip = buildTrip({ ...input, plans: 'Sat: walk, 25 degrees' }, SAMPLE_ITEMS, 'F');
    const cold = trip.entries.find((e) => e.date === '2027-04-03')!;
    expect(cold.pieces.outer).toBeDefined();
    expect(cold.pieces.layer).toBeDefined();
  });
  it('copes with an empty closet', () => {
    const trip = buildTrip(input, [], 'F');
    expect(trip.entries.every((e) => Object.keys(e.pieces).length === 0)).toBe(true);
    expect(trip.caveats.length).toBeGreaterThan(0);
  });
});

describe('checklist', () => {
  const trip = { ...input, id: 't', unit: 'F' as const, createdAt: 1, ticked: [], entries: buildTrip(input, SAMPLE_ITEMS, 'F').entries };
  it('lists each piece once, grouped, with the days it is worn', () => {
    const groups = checklist(trip, SAMPLE_ITEMS);
    const ids = groups.flatMap((g) => g.rows.map((r) => r.id));
    expect(new Set(ids).size).toBe(ids.length);
    const worn = new Set(trip.entries.flatMap((e) => Object.values(e.pieces)));
    expect(ids.filter((id) => !id.startsWith('extra:')).sort()).toEqual([...worn].sort());
  });
  it('adds essentials that follow from the trip', () => {
    const extras = checklist(trip, SAMPLE_ITEMS).find((g) => g.id === 'extras')!.rows;
    expect(extras.find((r) => r.id === 'extra:underwear')!.label).toContain('5');
    expect(extras.some((r) => r.id === 'extra:umbrella')).toBe(true);
    expect(extras.some((r) => r.id === 'extra:swimwear')).toBe(false);
  });
  it('drops pieces that were deleted from the closet', () => {
    const groups = checklist(trip, []);
    expect(groups.map((g) => g.id)).toEqual(['extras']);
  });
  it('swaps one day without touching the others', () => {
    const first = trip.entries[0]!;
    const next = replaceEntryPieces(trip, first.id, { ...first.pieces, shoes: 'sample-chelsea-boots' }, ['x']);
    expect(next.entries[0]!.pieces.shoes).toBe('sample-chelsea-boots');
    expect(next.entries.slice(1)).toEqual(trip.entries.slice(1));
    expect(trip.entries[0]).toBe(first);
  });
});
