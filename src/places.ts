import type { IJupyterGISModel } from '@jupytergis/schema';

import type { Stop } from './highlights';
import { groundDistance, type Place } from './terrain';

export type Destination = Place & { name: string; zoom: number };

export const DESTINATIONS: Record<string, Destination[]> = {
  Cities: [
    { name: 'Paris', lng: 2.3125, lat: 48.8604, zoom: 14 },
    { name: 'Rome', lng: 12.4853, lat: 41.8955, zoom: 14 },
    { name: 'London', lng: -0.1121, lat: 51.5045, zoom: 13.8 },
    { name: 'Istanbul', lng: 28.9784, lat: 41.0128, zoom: 14 },
    { name: 'Delhi', lng: 77.2167, lat: 28.5833, zoom: 11.6 },
    { name: 'Jaipur', lng: 75.8267, lat: 26.9239, zoom: 14 },
    { name: 'Agra', lng: 78.0322, lat: 27.1768, zoom: 14 },
    { name: 'New York', lng: -73.9855, lat: 40.7484, zoom: 13.8 },
    { name: 'Tokyo', lng: 139.7528, lat: 35.6852, zoom: 13.5 },
    { name: 'Sydney', lng: 151.2131, lat: -33.8586, zoom: 14 }
  ],
  Nature: [
    { name: 'Mont Blanc', lng: 6.8874, lat: 45.8793, zoom: 12 },
    { name: 'Matterhorn', lng: 7.7, lat: 45.99, zoom: 12.2 },
    { name: 'Mount Everest', lng: 86.88, lat: 27.98, zoom: 12 },
    { name: 'Grand Canyon', lng: -112.1075, lat: 36.0817, zoom: 12.4 },
    { name: 'Yosemite', lng: -119.56, lat: 37.735, zoom: 12.8 },
    { name: 'Geirangerfjord', lng: 7.16, lat: 62.1, zoom: 12 }
  ]
};

export const PARIS = DESTINATIONS.Cities[0];

export function nearestDestination(place: Place): Destination {
  return Object.values(DESTINATIONS)
    .flat()
    .reduce((nearest, destination) =>
      groundDistance(place, destination) < groundDistance(place, nearest) ? destination : nearest
    );
}

// A map with this key is a tour, and starts as one.
export const KEY = 'lineOfSightPlaces';

export function isSame(a: Stop, b: Stop): boolean {
  return a.name === b.name && a.lng === b.lng;
}

function isStop(value: unknown): value is Stop {
  const { name, kind, lng, lat } = (value ?? {}) as Stop;
  return typeof name === 'string' && typeof kind === 'string' && Number.isFinite(lng) && Number.isFinite(lat);
}

export function savedPlaces({ sharedModel }: IJupyterGISModel): Stop[] {
  try {
    const saved: unknown = JSON.parse(sharedModel.metadata[KEY] || '[]');
    return Array.isArray(saved) ? saved.filter(isStop) : [];
  } catch (error) {
    console.error('The saved places in this map are damaged.', error);
    return [];
  }
}

export function isTour({ sharedModel }: IJupyterGISModel): boolean {
  return KEY in sharedModel.metadata;
}

export function savePlaces({ sharedModel }: IJupyterGISModel, places: Stop[]): void {
  sharedModel.metadata = { ...sharedModel.metadata, [KEY]: JSON.stringify(places) };
}
