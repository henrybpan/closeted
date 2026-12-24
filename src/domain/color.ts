export interface ColorInfo {
  id: string;
  label: string;
  hex: string;
  /** Neutrals sit quietly next to anything. */
  neutral: boolean;
}

const define = <const T extends readonly ColorInfo[]>(list: T) => list;

export const COLORS = define([
  { id: 'white', label: 'White', hex: '#f4f4f2', neutral: true },
  { id: 'ivory', label: 'Ivory', hex: '#e8dcc0', neutral: true },
  { id: 'grey', label: 'Grey', hex: '#9a9b9d', neutral: true },
  { id: 'charcoal', label: 'Charcoal', hex: '#45474a', neutral: true },
  { id: 'black', label: 'Black', hex: '#1c1c1e', neutral: true },
  { id: 'navy', label: 'Navy', hex: '#20273f', neutral: true },
  { id: 'denim', label: 'Denim blue', hex: '#43607f', neutral: true },
  { id: 'sand', label: 'Sand', hex: '#b9a077', neutral: true },
  { id: 'lightblue', label: 'Pale blue', hex: '#a8bfe0', neutral: false },
  { id: 'blue', label: 'Blue', hex: '#2f5fc4', neutral: false },
  { id: 'teal', label: 'Teal', hex: '#2c4748', neutral: false },
  { id: 'green', label: 'Green', hex: '#3f8a52', neutral: false },
  { id: 'olive', label: 'Olive', hex: '#4c5230', neutral: false },
  { id: 'yellow', label: 'Yellow', hex: '#e2b73a', neutral: false },
  { id: 'orange', label: 'Orange', hex: '#e07a34', neutral: false },
  { id: 'caramel', label: 'Caramel', hex: '#a5581c', neutral: false },
  { id: 'brown', label: 'Brown', hex: '#53361f', neutral: false },
  { id: 'burgundy', label: 'Burgundy', hex: '#561c27', neutral: false },
  { id: 'red', label: 'Red', hex: '#c0302c', neutral: false },
  { id: 'pink', label: 'Pink', hex: '#e3a5b4', neutral: false },
  { id: 'purple', label: 'Purple', hex: '#6b4a92', neutral: false },
] as const);

export type ColorId = (typeof COLORS)[number]['id'];

const BY_ID = new Map<string, ColorInfo>(COLORS.map((c) => [c.id, c]));
export const colorInfo = (id: ColorId): ColorInfo => BY_ID.get(id) ?? COLORS[0];
export const isColorId = (value: string): value is ColorId => BY_ID.has(value);
