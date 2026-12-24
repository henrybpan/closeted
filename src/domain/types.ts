import type { ColorId } from './color';

export type CategoryId =
  | 'outerwear' | 'tops' | 'knitwear' | 'bottoms' | 'dresses' | 'shoes' | 'accessories';

export type Level = 1 | 2 | 3 | 4 | 5;

export type ItemImage =
  | { kind: 'url'; url: string }
  | { kind: 'stored'; bytes: ArrayBuffer; mime: string };

export interface Price { amount: number; /** ISO 4217, such as "USD". */ currency: string }

export interface Item {
  id: string;
  name: string;
  category: CategoryId;
  type: string;
  color: ColorId;
  fabric: string;
  warmth: Level;
  formality: Level;
  patterned: boolean;
  notes: string;
  source: 'sample' | 'personal';
  image: ItemImage;
  /** Shop details are optional: samples and pieces added before importing existed have none. */
  brand?: string;
  /** The maker's own colour name, such as "Blue Night". */
  shade?: string;
  price?: Price;
  link?: string;
  createdAt: number;
  updatedAt: number;
}

export type Slot = 'outer' | 'layer' | 'top' | 'dress' | 'bottom' | 'shoes' | 'accessory';
export type Pieces = Partial<Record<Slot, string>>;

export interface Look {
  id: string;
  title: string;
  brief: string;
  /** How to read a bare number of degrees in the brief. */
  unit: TempUnit;
  pieces: Pieces;
  reasons: string[];
  createdAt: number;
}

export interface TripEntry {
  id: string;
  date: string;
  label: string;
  brief: string;
  pieces: Pieces;
  reasons: string[];
}

export interface Trip {
  id: string;
  destination: string;
  start: string;
  end: string;
  weather: string;
  /** How to read a bare number of degrees in the weather and plans. */
  unit: TempUnit;
  plans: string;
  entries: TripEntry[];
  ticked: string[];
  createdAt: number;
}

export type TempUnit = 'F' | 'C';

export interface Prefs {
  unit: TempUnit;
  samplesSeeded: boolean;
}
