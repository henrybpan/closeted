import { useState } from 'react';
import { parseBrief, type Brief } from '../domain/brief';
import { slotOf, SLOTS } from '../domain/catalog';
import { explainLook } from '../domain/explain';
import { replacePiece, resolvePieces, suggestLooks, type Suggestion } from '../domain/stylist';
import type { Item, Look, Pieces, Slot, TempUnit } from '../domain/types';

const LOOKS = 3;
const REMEMBERED = 30;

interface State {
  text: string;
  unit: TempUnit;
  held: Pieces;
  looks: Suggestion[];
  caveats: string[];
  seen: Pieces[];
  seed: number;
}

export interface Builder extends Omit<State, 'seen' | 'seed'> {
  brief: Brief;
  /** True once looks have been worked out at least once. */
  started: boolean;
  find(text: string, unit: TempUnit): void;
  again(): void;
  toggleHold(slot: Slot, id: string): void;
  changeLook(index: number, pieces: Pieces): void;
  styleItem(item: Item, unit: TempUnit): void;
  openLook(look: Look): void;
}

export const degrees = (tempF: number, unit: TempUnit): string =>
  `${unit === 'C' ? Math.round(((tempF - 32) * 5) / 9) : tempF} degrees`;

export const examplesFor = (unit: TempUnit): readonly string[] => [
  `Dinner tonight, ${degrees(60, unit)} outside`,
  `Office, ${degrees(52, unit)} and rain`,
  `Weekend walk, ${degrees(40, unit)}`,
  `Picnic, ${degrees(84, unit)}`,
];

const OCCASION_FOR_LEVEL = { 1: 'Easy weekend', 2: 'Coffee', 3: 'Dinner', 4: 'Office', 5: 'Wedding' } as const;

/** A setting where this piece makes sense, as an editable starting point. */
function settingFor(item: Item, unit: TempUnit): string {
  const temp = /^(Shorts|Sandals|Tank top)$/.test(item.type) ? 80 : item.warmth >= 5 ? 40 : 62;
  return `${OCCASION_FOR_LEVEL[item.formality]}, ${degrees(temp, unit)}`;
}

function work(state: State, items: readonly Item[]): State {
  const brief = parseBrief(state.text, { unit: state.unit, items });
  const { looks, caveats } = suggestLooks(items, brief, { count: LOOKS, seed: state.seed, held: state.held, seen: state.seen });
  return { ...state, looks, caveats, seen: [...state.seen, ...looks.map((l) => l.pieces)].slice(-REMEMBERED) };
}

export function useBuilder(items: readonly Item[]): Builder {
  const [state, setState] = useState<State | null>(null);
  const current: State = state ?? { text: '', unit: 'F', held: {}, looks: [], caveats: [], seen: [], seed: 1 };
  const brief = parseBrief(current.text, { unit: current.unit, items });
  // A held piece may since have been deleted.
  const resolved = resolvePieces(current.held, items);
  const held: Pieces = Object.fromEntries(SLOTS.flatMap((s) => (resolved[s] ? [[s, resolved[s].id]] : [])));

  return {
    text: current.text, unit: current.unit, held, looks: current.looks, caveats: current.caveats, brief,
    started: state !== null,
    find: (text, unit) => setState(work({ ...current, held, text, unit, seen: [], seed: current.seed + 1 }, items)),
    again: () => setState(work({ ...current, held, seed: current.seed + 1 }, items)),
    toggleHold: (slot, id) => setState({
      ...current, held: held[slot] === id ? replacePiece(held, slot, null) : replacePiece(held, slot, id),
    }),
    changeLook: (index, pieces) => {
      const before = current.looks[index]?.pieces ?? {};
      const swappedOut = SLOTS.filter((s) => held[s] && before[s] === held[s] && pieces[s] !== held[s]);
      setState({
        ...current,
        held: swappedOut.reduce<Pieces>((h, s) => replacePiece(h, s, null), held),
        looks: current.looks.map((l, i) => (i === index ? { pieces, ...explainLook(resolvePieces(pieces, items), brief) } : l)),
      });
    },
    styleItem: (item, unit) => setState(work({
      ...current, text: settingFor(item, unit), unit, held: { [slotOf(item)]: item.id }, seen: [], seed: current.seed + 1,
    }, items)),
    openLook: (look) => setState({
      ...current, text: look.brief, unit: look.unit, held: {}, caveats: [], seen: [look.pieces],
      looks: [{ title: look.title, pieces: look.pieces, reasons: look.reasons }],
    }),
  };
}
