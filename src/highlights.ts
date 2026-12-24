import { monumentAt } from './monuments';
import { groundDistance, type Place } from './terrain';

export interface Stop extends Place {
  name: string;
  kind: string;
  title?: string;
  text?: string;
  bearing?: number;
}

export interface Highlight extends Stop {
  title: string;
  fame: number;
}

export type Climb = 'peak' | 'rim' | 'roof' | 'street' | 'front';

type Row = [title: string, kind: string, lng: number, lat: number, fame: number];

const ZOOM = 5;
const TILES = 2 ** ZOOM;
const CLOSE = 16.4;
const SAME_SPOT = 150;
const ZOOMS: Record<string, number> = {
  Peak: 13.2, Glacier: 13, Canyon: 12.6, Fjord: 12.4, Lake: 13.4, 'National park': 12,
  Cliff: 14.5, Waterfall: 15.5, Beach: 14.8, Viewpoint: 14.5,
  Tower: 15.6, Bridge: 15.6, Dam: 15.2, Stadium: 16, 'Sports venue': 16, Park: 15.2, Garden: 15.8, Zoo: 15.5,
  'Theme park': 15.4, Street: 15.8, Castle: 16
};
const PEAKS = ['Peak', 'Cliff'];
const RIMS = ['Canyon', 'Fjord', 'Glacier', 'Lake', 'National park', 'Waterfall'];
const BUILT = [
  'Tower', 'Arch', 'Castle', 'Palace', 'Church', 'Mosque', 'Temple', 'Monastery', 'Place of worship', 'Tomb', 'Lighthouse', 'Museum', 'Theatre', 'Landmark', 'Monument'
];
const STREETS = ['Street', 'Square'];

const tiles = new Map<string, Promise<Highlight[]>>();

export function zoomFor({ kind }: Stop): number {
  return ZOOMS[kind] ?? CLOSE;
}

export function climbFor(stop: Stop): Climb | undefined {
  const { kind, bearing } = stop;
  return PEAKS.includes(kind) ? 'peak'
    : RIMS.includes(kind) ? 'rim'
    : BUILT.includes(kind) || monumentAt(stop) ? (bearing === undefined ? 'front' : 'roof')
    : STREETS.includes(kind) ? 'street'
    : undefined;
}

async function load(x: number, y: number): Promise<Highlight[]> {
  const { default: rows } = await import(`../highlights/${x}-${y}.json`);
  return (rows as Row[]).map(([title, kind, lng, lat, fame]) => ({
    name: title.replace(/( \(.*\)|, .*)$/, ''),
    title,
    kind,
    lng,
    lat,
    fame
  }));
}

function tile(x: number, y: number): Promise<Highlight[]> {
  const key = `${x}-${y}`;
  let found = tiles.get(key);
  if (!found) {
    found = load(x, y).catch(error => {
      // There is no file for tiles without highlights, such as the open sea.
      if (error.code === 'MODULE_NOT_FOUND') {
        return [];
      }
      tiles.delete(key);
      throw error;
    });
    tiles.set(key, found);
  }
  return found;
}

function column(lng: number): number {
  return Math.floor(((lng + 180) / 360) * TILES);
}

function row(lat: number): number {
  const y = 0.5 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / (2 * Math.PI);
  return Math.min(TILES - 1, Math.max(0, Math.floor(y * TILES)));
}

export async function highlightsAround(centre: Place, radius: number): Promise<Highlight[]> {
  const dLat = radius / 111_320;
  const dLng = dLat / Math.cos((centre.lat * Math.PI) / 180);
  const wanted = [];
  for (let x = column(centre.lng - dLng); x <= column(centre.lng + dLng); x++) {
    for (let y = row(centre.lat + dLat); y <= row(centre.lat - dLat); y++) {
      wanted.push(tile((x + TILES) % TILES, y));
    }
  }
  return (await Promise.all(wanted))
    .flat()
    .filter(highlight => groundDistance(centre, highlight) <= radius)
    .sort((a, b) => b.fame - a.fame);
}

export function highlightsAt(place: Place): Promise<Highlight[]> {
  return highlightsAround(place, SAME_SPOT).catch(() => []);
}
