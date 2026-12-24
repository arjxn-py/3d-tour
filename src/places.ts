import type { IJupyterGISModel } from '@jupytergis/schema';
import { PageConfig } from '@jupyterlab/coreutils';

import type { Stop } from './highlights';
import { RANGE, groundDistance, type Place } from './terrain';

export type Destination = Place & { name: string; zoom: number; bearing?: number };

export const PARIS: Destination = { name: 'Paris', lng: 2.30333, lat: 48.85259, zoom: 14, bearing: 313 };

export const DESTINATIONS: Destination[] = [
  { name: 'Agra', lng: 78.0419, lat: 27.1797, zoom: 14, bearing: 180 },
  PARIS,
  { name: 'Mount Everest', lng: 86.8286, lat: 27.9957, zoom: 11.8, bearing: 95 },
  { name: 'Istanbul', lng: 28.97878, lat: 41.01308, zoom: 14, bearing: 172 },
  { name: 'New York', lng: -73.9855, lat: 40.7484, zoom: 13.8, bearing: 65 },
  { name: 'Yosemite', lng: -119.6774, lat: 37.7157, zoom: 11.4, bearing: 75 },
  { name: 'London', lng: -0.1196, lat: 51.501, zoom: 13.8, bearing: 262 },
  { name: 'Rome', lng: 12.48899, lat: 41.89118, zoom: 14, bearing: 110 },
  { name: 'Matterhorn', lng: 7.7606, lat: 45.9838, zoom: 12, bearing: 264 },
  { name: 'Sydney', lng: 151.2222, lat: -33.8594, zoom: 14, bearing: 294 },
  { name: 'Delhi', lng: 77.2245, lat: 28.613, zoom: 12, bearing: 91 },
  { name: 'Grand Canyon', lng: -112.1077, lat: 36.0617, zoom: 12.4, bearing: 13 },
  { name: 'Mont Blanc', lng: 6.8376, lat: 45.9339, zoom: 11.3, bearing: 169 },
  { name: 'Geirangerfjord', lng: 7.218, lat: 62.0915, zoom: 11.6, bearing: 318 },
  { name: 'Jaipur', lng: 75.8541, lat: 26.9839, zoom: 12.4, bearing: 298 },
  { name: 'Tokyo', lng: 139.8097, lat: 35.7305, zoom: 12.8, bearing: 177 }
];

export function nearestDestination(place: Place): Destination {
  return DESTINATIONS.reduce((nearest, destination) =>
    groundDistance(place, destination) < groundDistance(place, nearest) ? destination : nearest
  );
}

export function destinationAt(place: Place): Destination | undefined {
  const nearest = nearestDestination(place);
  return groundDistance(place, nearest) < RANGE ? nearest : undefined;
}

export const KEEPS_PLACES = !PageConfig.getOption('contentsStorageDrivers').includes('memoryStorageDriver');

// A map with this key is a tour, and starts as one.
export const KEY = 'jupytourPlaces';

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
