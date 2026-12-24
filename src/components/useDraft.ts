import { useReducer } from 'react';
import { typeDefaults } from '../domain/catalog';
import type { ColorId } from '../domain/color';
import { applySuggestion, BLANK, draftOf, type Draft } from '../domain/draft';
import type { Suggested } from '../domain/suggest';
import type { CategoryId, Item } from '../domain/types';

interface FormState {
  draft: Draft;
  /** What the wearer set by hand. An import or a photo never changes these. */
  touched: ReadonlySet<keyof Draft>;
  colorFrom: 'start' | 'photo' | 'link' | 'wearer';
  photoColor: ColorId | null;
  importedLink: string;
}

type Action =
  | { do: 'edit'; part: Partial<Draft> }
  | { do: 'kind'; category: CategoryId; type: string }
  | { do: 'photo'; color: ColorId | null }
  | { do: 'import'; fields: Suggested }
  | { do: 'keepLink'; link: string };

function takeImport(state: FormState, fields: Suggested): FormState {
  const importedLink = fields.link ?? '';
  // Edits made to one imported product say nothing about the next one.
  const isAnother = state.importedLink !== '' && state.importedLink !== importedLink;
  const touched: FormState['touched'] = isAnother ? new Set() : state.touched;
  const draft = applySuggestion(state.draft, fields, touched);
  if (touched.has('color') || touched.has('shade')) return { ...state, draft, touched, importedLink };
  return fields.color
    ? { ...state, draft, touched, importedLink, colorFrom: 'link' }
    : { ...state, draft: { ...draft, color: state.photoColor ?? BLANK.color }, touched, importedLink, colorFrom: state.photoColor ? 'photo' : 'start' };
}

function reduce(state: FormState, action: Action): FormState {
  const { draft, touched } = state;
  switch (action.do) {
    case 'edit':
      return { ...state, draft: { ...draft, ...action.part }, touched: new Set([...touched, ...(Object.keys(action.part) as (keyof Draft)[])]), colorFrom: action.part.color ? 'wearer' : state.colorFrom };
    case 'kind': {
      const { category, type } = action;
      const [warmth, formality] = typeDefaults(type);
      // Once chosen by hand, warmth and dress level stop following the type.
      const levels = touched.has('warmth') || touched.has('formality') ? {} : { warmth, formality };
      return { ...state, draft: { ...draft, category, type, ...levels }, touched: new Set([...touched, 'category', 'type']) };
    }
    case 'photo': {
      const isOpen = state.colorFrom === 'start' || state.colorFrom === 'photo';
      return { ...state, photoColor: action.color, ...(isOpen && action.color ? { draft: { ...draft, color: action.color }, colorFrom: 'photo' } : {}) };
    }
    case 'import':
      return takeImport(state, action.fields);
    case 'keepLink':
      return draft.link ? state : { ...state, draft: { ...draft, link: action.link } };
  }
}

const begin = (item?: Item): FormState => ({
  draft: item ? draftOf(item) : BLANK,
  touched: new Set(item ? ['warmth', 'formality'] : []),
  colorFrom: item ? 'wearer' : 'start',
  photoColor: null,
  importedLink: '',
});

/** The form's values, and where each came from. */
export const useDraft = (item?: Item) => useReducer(reduce, item, begin);
