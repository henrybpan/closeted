import { formatTemp, type Brief } from './brief';
import { FORMALITY_LABEL } from './catalog';
import { colorInfo, type ColorId } from './color';
import { pairScore } from './harmony';
import { isRainReady, type Outfit } from './scoring';
import { capitalise, joinList, midSentence } from './text';
import type { Item } from './types';

const PLURAL_TYPES = new Set(['Jeans', 'Chinos', 'Tailored trousers', 'Casual trousers', 'Joggers', 'Shorts', 'Dungarees', 'Gloves', 'Sunglasses']);
const isPlural = (item: Item) => item.category === 'shoes' || PLURAL_TYPES.has(item.type);
const the = (item: Item) => `the ${midSentence(item.name)}`;
const does = (item: Item, plural: string, singular: string) => (isPlural(item) ? plural : singular);
const colorName = (id: ColorId) => colorInfo(id).label.toLowerCase();

const TAKES_THE = /^(office|gym|beach|pool|park|airport|opera|ballet|theatre|theater|museum|gallery|weekend|bar|trail|train|day)$/;
const TAKES_A = /^(wedding|funeral|christening|graduation|interview|meeting|work meeting|client|presentation|conference|run|hike|flight|road trip|date|date night|party|cocktail party|birthday|concert|gig|festival|picnic|barbecue|bbq|walk|stroll|day out|movie night|gala|boat|swim)$/;

/** The occasion as it reads in a sentence: "the office", "a hike", "dinner". */
export const occasionPhrase = ({ label }: Pick<Brief, 'label'>): string => {
  if (label === 'the day') return 'every day';
  if (TAKES_THE.test(label)) return `the ${label}`;
  return TAKES_A.test(label) ? `${/^[aeiou]/.test(label) ? 'an' : 'a'} ${label}` : label;
};

const mainPieces = (o: Outfit): Item[] =>
  [o.outer, o.layer, o.top, o.dress, o.bottom, o.shoes].filter((i) => i !== undefined);

function weatherReason({ outer, layer, top, dress }: Outfit, brief: Brief): string | null {
  const when = brief.tempGiven ? `At ${formatTemp(brief.tempF, brief.unit)}` : 'On a mild day';
  const base = top ?? dress;
  if (outer && layer) {
    return brief.tempF < 52
      ? `${when} you need both layers: ${the(layer)} under ${the(outer)}.`
      : `${when}, wear ${the(layer)} under ${the(outer)} and take one off indoors.`;
  }
  if (outer && base) return `${when}, ${the(outer)} over ${the(base)} is enough.`;
  if (layer && base) return `${when}, ${the(layer)} over ${the(base)} does the work of a jacket.`;
  const only = layer ?? base;
  if (!only) return null;
  return brief.tempF >= 74 ? `${when}, ${the(only)} is all you need on top.` : `${when}, ${the(only)} ${does(only, 'stand', 'stands')} alone.`;
}

function rainReason({ outer, shoes }: Outfit, brief: Brief): string | null {
  if (!brief.rain) return null;
  if (outer && isRainReady(outer)) return `${capitalise(the(outer))} handles the rain.`;
  return shoes?.type === 'Boots' ? `${capitalise(the(shoes))} keep your feet dry.` : null;
}

function dressCodeReason(outfit: Outfit, brief: Brief): string | null {
  const pieces = mainPieces(outfit);
  const sorted = [...pieces].sort((a, b) => b.formality - a.formality);
  const [smartest, plainest] = [sorted[0], sorted.at(-1)];
  if (!smartest || !plainest) return null;
  const occasion = occasionPhrase(brief);
  if (smartest.formality - plainest.formality >= 2) {
    return `${capitalise(the(smartest))} ${does(smartest, 'smarten', 'smartens')} it up for ${occasion}, and ${the(plainest)} ${does(plainest, 'keep', 'keeps')} it relaxed.`;
  }
  const average = pieces.reduce((n, i) => n + i.formality, 0) / pieces.length;
  if (brief.formality === 1 && average <= 2.2) return `Relaxed enough for ${occasion}.`;
  if (Math.abs(average - brief.formality) <= 0.6) {
    return `Every piece sits close to ${FORMALITY_LABEL[brief.formality].toLowerCase()}, about right for ${occasion}.`;
  }
  return average > brief.formality ? `On the smart side for ${occasion}.` : `On the casual side for ${occasion}.`;
}

function colorReason(outfit: Outfit): string | null {
  const pieces = mainPieces(outfit).filter((i) => i.category !== 'shoes');
  const colors = [...new Set(pieces.map((i) => i.color))];
  const accents = colors.filter((c) => !colorInfo(c).neutral);
  const quiet = colors.filter((c) => colorInfo(c).neutral).map(colorName);
  if (pieces.length < 2) return null;
  if (colors.length === 1) return `One colour from top to bottom: ${colorName(colors[0]!)}.`;
  if (accents.length === 0) return `${capitalise(joinList(quiet))} are all neutrals, so nothing competes.`;
  if (accents.length === 1 && quiet.length) {
    return `${capitalise(colorName(accents[0]!))} is the one colour. ${capitalise(joinList(quiet))} ${quiet.length > 1 ? 'stay' : 'stays'} quiet around it.`;
  }
  const easy = accents.every((a, i) => accents.slice(i + 1).every((b) => pairScore(a, b) > 0));
  const names = joinList(accents.map(colorName));
  return easy ? `${capitalise(names)} are easy together.` : `${capitalise(names)} make a bolder mix.`;
}

function title(outfit: Outfit): string {
  const hero = outfit.outer ?? outfit.layer ?? outfit.dress ?? outfit.top;
  const partner = hero === outfit.dress ? outfit.shoes : outfit.bottom ?? outfit.shoes;
  if (!hero) return 'Look';
  return partner ? `${capitalise(hero.name)} and ${midSentence(partner.name)}` : capitalise(hero.name);
}

/** A title and short reasons, each drawn from the pieces actually in the look. */
export function explainLook(outfit: Outfit, brief: Brief): { title: string; reasons: string[] } {
  const reasons = [weatherReason(outfit, brief), rainReason(outfit, brief), dressCodeReason(outfit, brief), colorReason(outfit)];
  return { title: title(outfit), reasons: reasons.filter((r) => r !== null) };
}
