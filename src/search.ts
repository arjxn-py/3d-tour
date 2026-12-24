import type { Destination } from './places';

export type Found = Destination & { region: string };

interface Answer {
  name: string;
  display_name: string;
  lat: string;
  lon: string;
  boundingbox: [south: string, north: string, west: string, east: string];
}

const API = 'https://nominatim.openstreetmap.org/search?';
const FARTHEST = 3;
const CLOSEST = 15;

export async function search(words: string): Promise<Found[]> {
  const response = await fetch(API + new URLSearchParams({ q: words, format: 'jsonv2', limit: '6' }));
  if (!response.ok) {
    throw new Error(`The place search answered with ${response.status}.`);
  }
  const answers: Answer[] = await response.json();
  return answers.map(({ name, display_name, lat, lon, boundingbox }) => {
    const [first, ...region] = display_name.split(', ');
    const [south, north, west, east] = boundingbox.map(Number);
    const zoom = Math.log2(360 / Math.max(east - west, north - south));
    return {
      name: name || first,
      region: region.join(', '),
      lng: Number(lon),
      lat: Number(lat),
      zoom: Math.min(CLOSEST, Math.max(FARTHEST, zoom))
    };
  });
}
