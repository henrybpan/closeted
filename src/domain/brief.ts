import { FORMALITY_LABEL } from './catalog';
import { capitalise, garmentWords, itemWords, stem, words } from './text';
import type { Item, Level, TempUnit } from './types';

export interface Brief {
  text: string;
  occasion: string;
  label: string;
  formality: Level;
  tempF: number;
  tempGiven: boolean;
  unit: TempUnit;
  rain: boolean;
  snow: boolean;
  evening: boolean;
  wantIds: string[];
  avoidIds: string[];
  understood: string[];
}

interface Context {
  unit: TempUnit;
  items: readonly Item[];
}

export const DEFAULT_TEMP_F = 65;

// Most specific first: "working lunch" is work, "beach wedding" is a wedding.
const OCCASIONS: readonly { id: string; formality: Level; match: RegExp; evening?: boolean }[] = [
  { id: 'blacktie', formality: 5, match: /\b(black[\s-]tie|white[\s-]tie|gala)\b/ },
  { id: 'wedding', formality: 5, match: /\b(wedding|funeral|christening|graduation)\b/ },
  { id: 'interview', formality: 4, match: /\binterview\b/ },
  { id: 'work', formality: 4, match: /\b(work(?: meeting)?|working|office|meeting|client|presentation|conference|business)\b/ },
  { id: 'sport', formality: 1, match: /\b(workout|gym|run|running|yoga|tennis|football|cycling)\b/ },
  { id: 'hike', formality: 1, match: /\b(hike|hiking|trail|camping|climbing)\b/ },
  { id: 'beach', formality: 1, match: /\b(beach|pool|swim|swimming|boat)\b/ },
  { id: 'travel', formality: 2, match: /\b(travel|flight|airport|train|road trip)\b/ },
  { id: 'opera', formality: 4, match: /\b(opera|ballet|cocktail party|cocktails)\b/, evening: true },
  { id: 'dinner', formality: 3, match: /\b(dinner|supper|restaurant)\b/, evening: true },
  { id: 'date', formality: 3, match: /\b(date night|date|theatre|theater)\b/, evening: true },
  { id: 'drinks', formality: 3, match: /\b(drinks|bar|party|birthday)\b/, evening: true },
  { id: 'concert', formality: 2, match: /\b(concert|gig|festival)\b/, evening: true },
  { id: 'picnic', formality: 1, match: /\b(picnic|barbecue|bbq|park)\b/ },
  { id: 'brunch', formality: 2, match: /\b(brunch|lunch|breakfast)\b/ },
  { id: 'city', formality: 2, match: /\b(museum|gallery|sightseeing|exploring|shopping|day out)\b/ },
  { id: 'errands', formality: 2, match: /\b(coffee|errands|weekend|walk|stroll|school run|school)\b/ },
  { id: 'home', formality: 1, match: /\b(home|lounging|movie night)\b/ },
];

const WEATHER_WORDS: readonly [RegExp, number][] = [
  [/\b(snow|snowy|snowing|freezing|icy)\b/, 28], [/\b(boiling|sweltering|scorching)\b/, 95],
  [/\bcold\b/, 40], [/\bchilly\b/, 50], [/\bcool\b/, 57], [/\bmild\b/, 65], [/\bwarm\b/, 75],
  [/\bhot\b(?! (date|yoga|tub))/, 86], [/\bwinter\b/, 38], [/\b(autumn|fall)\b/, 55], [/\bspring\b/, 60], [/\bsummer\b/, 80],
];

const NEGATED = /\b(?:no|not|without|never|isn'?t|won'?t)(?:\s+\w+)?\s+$/;
const DEGREE = String.raw`\s*(?:(?:°|º|degrees?|deg\b)\s*(celsius|fahrenheit|c|f)?(?![a-z])|(celsius|fahrenheit|c|f)\b)`;
const RANGE = new RegExp(String.raw`(?<!\d)(-?\d{1,3})\s*(?:°|º|degrees?)?\s*(?:-|–|to|and)\s*(-?\d{1,3})${DEGREE}`);
const SINGLE = new RegExp(String.raw`(?<!\d)(-?\d{1,3})${DEGREE}`);
const DECADE = /\b(?:(low|mid|high|upper)[\s-]+)?(\d{1,2})0'?s\b(?!\s+(?:party|theme|music|night))/;
const DECADE_OFFSET: Record<string, number> = { low: 2, mid: 5, high: 8, upper: 8 };

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const toF = (value: number, unit: string) => (unit.startsWith('c') ? (value * 9) / 5 + 32 : value);

function present(text: string, pattern: RegExp): string | null {
  const hit = pattern.exec(text);
  return hit && !NEGATED.test(text.slice(0, hit.index)) ? hit[0] : null;
}

function readTemperature(text: string, unit: TempUnit): number | null {
  const fallback = unit.toLowerCase();
  const range = RANGE.exec(text);
  if (range) return toF((Number(range[1]) + Number(range[2])) / 2, range[3] ?? range[4] ?? fallback);
  const single = SINGLE.exec(text);
  if (single) return toF(Number(single[1]), single[2] ?? single[3] ?? fallback);
  const decade = DECADE.exec(text);
  if (decade) return toF(Number(decade[2]) * 10 + (DECADE_OFFSET[decade[1] ?? 'mid'] ?? 5), fallback);
  return WEATHER_WORDS.find(([pattern]) => present(text, pattern))?.[1] ?? null;
}

function readFormality(text: string, base: Level): Level {
  if (/\b(smart|business)[\s-]casual\b/.test(text)) return 3;
  if (present(text, /\b(casual|relaxed|low[\s-]key|laid[\s-]back|informal)\b/)) return clamp(base - 1, 1, 5) as Level;
  if (present(text, /\bformal\b/)) return Math.max(base, 4) as Level;
  if (present(text, /\b(fancy|dressy|smart|elegant|upscale|nice)\b/)) return clamp(base + 1, 1, 5) as Level;
  return base;
}

interface Mention { ids: string[]; phrase: string }

/** Up to four words following each trigger, cut at punctuation or a conjunction. */
function phrasesAfter(text: string, trigger: RegExp): string[][] {
  return [...text.matchAll(trigger)].map((hit) => {
    const rest = text.slice(hit.index + hit[0].length).split(/[,.;\n]|\b(?:and|or|but|with)\b/)[0] ?? '';
    return words(rest).slice(0, 4);
  });
}

function wanted(text: string, items: readonly Item[]): Mention[] {
  return phrasesAfter(text, /\b(?:with|wearing|wear|in|include|using)\s+(?:(?:my|the|a)\s+)?/g).flatMap((phrase) => {
    const scored = items.map((item) => {
      const all = itemWords(item);
      const garment = garmentWords(item);
      const hits = phrase.filter((w) => all.has(stem(w)));
      return { id: item.id, hits: phrase.some((w) => garment.has(stem(w))) ? hits : [] };
    });
    const best = Math.max(0, ...scored.map((s) => s.hits.length));
    if (best === 0) return [];
    const top = scored.filter((s) => s.hits.length === best);
    return [{ ids: top.map((s) => s.id), phrase: (top[0]?.hits ?? []).join(' ') }];
  });
}

function ruledOut(text: string, items: readonly Item[]): Mention[] {
  const cleaned = text.replace(/\b(black|white)[\s-]tie\b/g, ' ');
  const vocabulary = items.map((item) => ({ id: item.id, set: itemWords(item) }));
  return phrasesAfter(cleaned, /\b(?:no|not|without|avoid|skip|except)\s+(?:(?:my|the|any|a|wearing)\s+)?/g).flatMap((phrase) => {
    const known = phrase.filter((w) => vocabulary.some((v) => v.set.has(stem(w))));
    if (known.length === 0) return [];
    const ids = vocabulary.filter((v) => known.every((w) => v.set.has(stem(w)))).map((v) => v.id);
    return ids.length ? [{ ids, phrase: known.join(' ') }] : [];
  });
}

export const formatTemp = (tempF: number, unit: TempUnit): string =>
  unit === 'C' ? `${Math.round(((tempF - 32) * 5) / 9)}°C` : `${Math.round(tempF)}°F`;

export function parseBrief(input: string, { unit, items }: Context): Brief {
  const text = input.toLowerCase().replace(/[’]/g, "'");
  const occasion = OCCASIONS.find((o) => present(text, o.match));
  const matched = occasion ? present(text, occasion.match) : null;
  const formality = readFormality(text, occasion?.formality ?? 2);
  const temp = readTemperature(text, unit);
  const tempF = clamp(temp ?? DEFAULT_TEMP_F, -60, 130);
  const rain = present(text, /\b(rain|rainy|raining|showers|drizzle|wet|storm|stormy)\b/) !== null;
  const snow = present(text, /\b(snow|snowy|snowing)\b/) !== null;
  const avoid = ruledOut(text, items);
  const avoidIds = [...new Set(avoid.flatMap((m) => m.ids))];
  // "without my trench" also contains "my trench"; a ruled-out piece is never wanted.
  const want = wanted(text, items)
    .map((m) => ({ ...m, ids: m.ids.filter((id) => !avoidIds.includes(id)) }))
    .filter((m) => m.ids.length > 0);
  const dressCodeStated = occasion !== undefined || formality !== 2;

  return {
    text: input.trim(),
    occasion: occasion?.id ?? 'everyday',
    label: matched ?? 'the day',
    formality, tempF, tempGiven: temp !== null, unit, rain, snow,
    evening: (occasion?.evening ?? false) || /\b(tonight|evening|night)\b/.test(text),
    wantIds: [...new Set(want.flatMap((m) => m.ids))],
    avoidIds,
    understood: [
      ...(matched ? [capitalise(matched)] : []),
      ...(dressCodeStated ? [FORMALITY_LABEL[formality]] : []),
      ...(temp !== null ? [formatTemp(tempF, unit)] : []),
      ...(rain ? ['Rain'] : []),
      ...(snow ? ['Snow'] : []),
      ...want.map((m) => `With ${m.phrase}`),
      ...avoid.map((m) => `No ${m.phrase}`),
    ],
  };
}
