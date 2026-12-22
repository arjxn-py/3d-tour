import type { Place } from './terrain';

export interface Person extends Place {
  id: string;
  name: string;
  bearing: number;
  lift: number;
  roof: number;
}

export interface Note extends Place {
  id: string;
  name: string;
  text: string;
  mine: boolean;
  at: number;
  roof: number;
}

export interface Sight {
  people: Person[];
  notes: Note[];
  hiddenPeople: number;
  hiddenNotes: number;
}

export type FromClient =
  | { type: 'stand'; lng: number; lat: number; bearing: number; lift: number }
  | { type: 'say'; text: string }
  | { type: 'leave'; text: string }
  | { type: 'remove'; id: string };

export type FromServer =
  | { type: 'sight'; id: string; sight: Sight }
  | { type: 'said'; id: string; name: string; text: string; heardBy?: number }
  | { type: 'failed'; reason: string };
