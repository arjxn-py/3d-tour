import { BUILT_RANGE, Buildings, FINE } from './buildings';
import type { Climb, Highlight } from './highlights';
import { MONUMENTS, monumentAt } from './monuments';
import type { Light } from './scenery';
import {
  EYE,
  RANGE,
  TILE,
  TILE_TIMEOUT,
  TILE_URL,
  Terrain,
  ZOOM,
  decodeTerrarium,
  bearing as bearingTo,
  groundDistance,
  highest,
  metresPerPixel,
  moved,
  project,
  tileUrl,
  unproject,
  type Place,
  type Point,
  type TileWindow
} from './terrain';
import type { Spot } from './view';
import { lookFrom, type Sight, type Viewshed } from './viewshed';

export interface LightRequest {
  id: number;
  place: Place;
  lift: number;
  bearing: number;
  cell: number;
  climb?: Climb;
  targets: (Highlight & { climb?: Climb })[];
}

interface Standpoint {
  place: Place;
  bearing?: number;
  towards?: Spot;
}

export interface Footing extends Standpoint {
  height: number;
  roof: number;
  hasRoof: boolean;
}

export type LightResult = { id: number } & (
  | Footing
  | (Footing & {
      hiddenMonuments: string[];
      inSight: Map<string, Spot>;
      near: Light;
      far: Light;
    })
  | { missing: 'terrain' | 'buildings' }
);

const canvas = new OffscreenCanvas(TILE, TILE);
const context = canvas.getContext('2d', { willReadFrequently: true })!;

const terrain = new Terrain(async (x, y) => {
  const response = await fetch(tileUrl(TILE_URL, ZOOM, x, y), { signal: AbortSignal.timeout(TILE_TIMEOUT) });
  if (response.status === 404) {
    return new Float32Array(TILE * TILE);
  }
  if (!response.ok) {
    throw new Error(`Elevation tile ${x}/${y} failed with ${response.status}`);
  }
  const bitmap = await createImageBitmap(await response.blob(), {
    colorSpaceConversion: 'none',
    premultiplyAlpha: 'none'
  });
  context.drawImage(bitmap, 0, 0);
  return decodeTerrarium(context.getImageData(0, 0, TILE, TILE).data);
});

const buildings = new Buildings();

const SHADOW = [14, 20, 44];
const DARKNESS = 175;
const FADE = 0.85;
const AHEAD = 10_000;
const REACH = { peak: 150, rim: 2500 };
const ROOF_REACH = 70;
const STREET = { reach: 300, view: 150 };
const STEP = 5;
const SIDES = [0, 30, -30, 60, -60, 90, -90];
const TURNS = [0, 15, -15, 30, -30, 45, -45, 60, -60];
const FRONT = { closest: 60, farthest: 1500, widest: 150, shown: 0.4 };
const DISTANCES = [4, 3, 5, 2.2];
const ROOF_PATIENCE = { climbing: 6000, standing: 600 };
const TOP_REACH = 25;
const AROUND: [number, number][] = [[TOP_REACH, 0], [-TOP_REACH, 0], [0, TOP_REACH], [0, -TOP_REACH]];

function shade(distance: number): number {
  return Math.min(1, Math.max(0, (1 - distance) / (1 - FADE)));
}

function paint({ size, cell, visible }: Viewshed, inner?: Viewshed): ImageData {
  const image = new ImageData(size, size);
  const radius = (size - 1) / 2;
  const hole = inner ? (inner.size * inner.cell) / size / cell : 0;
  for (let row = 1; row < size - 1; row++) {
    for (let column = 1; column < size - 1; column++) {
      const distance = Math.hypot(row - radius, column - radius) / radius;
      if (distance >= 1) {
        continue;
      }
      const i = row * size + column;
      const lit =
        visible[i] * 4 + visible[i - 1] + visible[i + 1] + visible[i - size] + visible[i + size];
      const dark = ((1 - lit / 8) * DARKNESS * shade(distance)) / 255;
      const covered = hole ? dark * shade(distance / hole) : 0;
      image.data.set(SHADOW, i * 4);
      image.data[i * 4 + 3] = ((dark - covered) / (1 - covered)) * 255;
    }
  }
  return image;
}

async function light(shed: Viewshed, inner?: Viewshed): Promise<Light> {
  const { size, left, top, cell } = shed;
  const corner = (dx: number, dy: number): [number, number] => {
    const { lng, lat } = unproject({ x: left + dx * cell, y: top + dy * cell });
    return [lng, lat];
  };
  return {
    image: await createImageBitmap(paint(shed, inner)),
    coordinates: [corner(0, 0), corner(size, 0), corner(size, size), corner(0, size)]
  };
}

function sees({ size, cell, left, top, visible }: Viewshed, { x, y }: Point): boolean | undefined {
  const column = Math.floor((x - left) / cell);
  const row = Math.floor((y - top) / cell);
  const isInside = Math.min(column, row) >= 0 && Math.max(column, row) < size;
  return isInside ? visible[row * size + column] === 1 : undefined;
}

function isSeen({ near, far }: Sight, place: Place, footprint: [number, number][] = []): boolean {
  const { x, y } = project(place);
  const scale = metresPerPixel(place.lat);
  return [[0, 0], ...footprint].some(([east, north]) => {
    const spot = { x: x + east / scale, y: y - north / scale };
    return sees(near, spot) ?? sees(far, spot) ?? true;
  });
}

function inTime<T>(loading: Promise<T>, patience: number): Promise<T | undefined> {
  const late = new Promise<undefined>(resolve => setTimeout(resolve, patience));
  return Promise.race([loading.catch(() => undefined), late]);
}

function roofsAround(place: Place, reach: number, patience: number) {
  return inTime(buildings.around(place, reach), patience);
}

async function stand({ place, bearing, climb }: LightRequest): Promise<Standpoint> {
  if (!climb) {
    return { place };
  }
  if (climb === 'peak' || climb === 'rim') {
    return { place: await terrain.summitNear(place, REACH[climb]) };
  }
  let patience = ROOF_PATIENCE.climbing;
  if (climb === 'front') {
    const front = await inTime(frontOf(place), patience);
    if (front) {
      return front;
    }
    patience = ROOF_PATIENCE.standing;
  }
  const reach = climb === 'street' ? STREET.reach + STREET.view + STEP : ROOF_REACH;
  const roofs = await roofsAround(place, reach, patience);
  if (!roofs) {
    return { place };
  }
  return climb === 'street'
    ? streetNear(place, bearing, roofs)
    : { place: highest(place, reach, FINE, roofs) };
}

function isFree(spot: Place, roofs: TileWindow): boolean {
  return !roofAt(spot, roofs) && [0, 90, 180, 270].every(side => !roofAt(moved(spot, side, STEP), roofs));
}

function widthOf(centre: Place, roofs: TileWindow): number {
  let width = STEP;
  for (let side = 0; side < 360; side += 45) {
    while (width < FRONT.widest && roofAt(moved(centre, side, width), roofs)) {
      width += STEP;
    }
  }
  return width;
}

let front: Place | undefined;

async function frontOf(place: Place): Promise<Standpoint | undefined> {
  const close = await buildings.around(place, TOP_REACH + FRONT.widest);
  const monument = monumentAt(place);
  const { lng, lat } = monument ?? highest(place, TOP_REACH, FINE, close);
  const centre = { lng, lat };
  const height = monument?.height ?? roofAt(centre, close);
  if (!monument && height <= EYE) {
    return undefined;
  }
  const width = monument
    ? Math.max(...monument.footprint.map(corner => Math.hypot(...corner)))
    : widthOf(centre, close);
  const distances = DISTANCES.map(times =>
    Math.min(FRONT.farthest, Math.max(FRONT.closest, times * height, times * 0.8 * width))
  );
  const reach = Math.max(...distances) + width + TOP_REACH;
  const [ground, roofs] = await Promise.all([
    terrain.around(place, reach),
    buildings.around(place, reach)
  ]);
  const altitude = (spot: Place) => {
    const { x, y } = project(spot);
    return ground.at(x, y);
  };
  const shown = (from: Place, to: Place) => {
    const distance = groundDistance(from, to);
    const side = bearingTo(from, to);
    const eye = altitude(from) + EYE;
    const base = (altitude(to) - eye) / distance;
    let hidden = base;
    let roofed = 0;
    for (let metres = STEP; metres < distance - width; metres += STEP) {
      const spot = moved(from, side, metres);
      const roof = roofAt(spot, roofs);
      hidden = Math.max(hidden, (altitude(spot) + roof - eye) / metres);
      roofed += roof > EYE ? STEP / distance : 0;
    }
    return Math.max(0, 1 - (hidden - base) / (height / distance)) - roofed / 2;
  };
  let best = { place, score: FRONT.shown };
  for (let side = 0; side < 360; side += 10) {
    const sunny = Math.cos((side * Math.PI) / 180) * -Math.sign(lat);
    for (const [i, distance] of distances.entries()) {
      const spot = moved(centre, side, distance);
      if (isFree(spot, roofs)) {
        const aside = Math.max(width * 0.6, distance * 0.35);
        const edges = [0, 90, -90].map(turn => moved(centre, side + turn, turn && aside));
        const seen = edges.reduce((sum, edge) => sum + shown(spot, edge), 0) / edges.length;
        const score = Math.round(seen * 10) / 10 + 0.05 * sunny - 0.05 * i;
        if (score > best.score) {
          best = { place: spot, score };
        }
      }
    }
  }
  if (best.place === place) {
    return undefined;
  }
  front = best.place;
  const towards = { ...centre, roof: height / 2, lift: 0 };
  return { place: front, bearing: bearingTo(front, centre), towards };
}

function streetNear(place: Place, bearing: number, roofs: TileWindow) {
  let best = { place, bearing, score: STREET.view - STREET.reach };
  for (let metres = 0; STREET.view - metres > best.score; metres += STEP) {
    for (const side of SIDES) {
      const spot = moved(place, bearing + side, metres);
      for (const turn of TURNS) {
        let view = 0;
        while (view < STREET.view && isFree(moved(spot, bearing + turn, view), roofs)) {
          view += STEP;
        }
        const score = view - metres - Math.abs(turn);
        if (view && score > best.score) {
          best = { place: spot, bearing: bearing + turn, score };
        }
      }
    }
  }
  return best;
}

function roofAt(place: Place, roofs?: TileWindow): number {
  const { x, y } = project(place);
  return roofs?.cell(Math.floor(x * FINE), Math.floor(y * FINE)) ?? 0;
}

let above = { roof: 0, hasRoof: false };

function lookUp(place: Place, roofs?: TileWindow): void {
  const top = roofs ? highest(place, ROOF_REACH, FINE, roofs) : place;
  const isFront = place.lng === front?.lng && place.lat === front.lat;
  above = { roof: roofAt(place, roofs), hasRoof: isFront || roofAt(top, roofs) > 0 };
}

async function land(standpoint: Standpoint): Promise<Footing> {
  const { place } = standpoint;
  const [height, roofs] = await Promise.all([
    terrain.height(place),
    roofsAround(place, ROOF_REACH, ROOF_PATIENCE.standing)
  ]);
  lookUp(place, roofs);
  return { ...standpoint, height, ...above };
}

async function show(
  { id, lift, cell, targets }: LightRequest,
  place: Place,
  ground: TileWindow,
  roofs?: TileWindow
) {
  if (roofs) {
    lookUp(place, roofs);
  }
  const sight = lookFrom(place, above.roof + lift, cell, ground, roofs);
  const footing = { place, height: sight.height, ...above };
  const near = await light(sight.near);
  const far = await light(sight.far, sight.near);
  const hiddenMonuments = MONUMENTS.filter(
    monument => !isSeen(sight, monument, monument.footprint)
  ).map(({ name }) => name);
  const inSight = new Map<string, Spot>();
  for (const target of targets) {
    if (groundDistance(place, target) > RANGE - REACH.peak) {
      continue;
    }
    const { name, title, climb } = target;
    const monument = MONUMENTS.find(monument => monument.name === name);
    const summit = climb === 'peak' ? highest(target, REACH.peak, 1, ground) : target;
    const { lng, lat } = monument ?? summit;
    const spot = { lng, lat };
    const isBuilt = roofs && groundDistance(place, spot) < BUILT_RANGE - TOP_REACH;
    const top = isBuilt ? highest(spot, TOP_REACH, FINE, roofs) : spot;
    if (isSeen(sight, top) || isSeen(sight, spot, monument?.footprint ?? AROUND)) {
      inSight.set(title, { ...spot, roof: monument?.height ?? (isBuilt ? roofAt(top, roofs) : 0) });
    }
  }
  const result: LightResult = { id, ...footing, hiddenMonuments, inSight, near, far };
  self.postMessage(result, { transfer: [near.image, far.image] });
}

let latest = 0;

function fail(id: number, missing: 'terrain' | 'buildings', error: unknown): void {
  if (id === latest) {
    console.error(error);
    self.postMessage({ id, missing } satisfies LightResult);
  }
}

self.onmessage = async ({ data }: MessageEvent<LightRequest>) => {
  const { id, cell } = data;
  latest = id;
  let place: Place;
  let ground: TileWindow;
  try {
    const spot = await stand(data);
    place = spot.place;
    if (cell === 1) {
      self.postMessage({ id, ...(await land(spot)) } satisfies LightResult);
    }
    ground = await terrain.around(place, RANGE);
  } catch (error) {
    fail(id, 'terrain', error);
    return;
  }
  if (cell > 1) {
    terrain.around(place, RANGE + AHEAD).catch(() => {});
  }
  const loading = buildings.around(place, BUILT_RANGE);
  const loaded = loading.catch(() => undefined);
  const now = new Promise<undefined>(resolve => setTimeout(resolve));
  const roofs = await Promise.race([loaded, now]);
  if (id === latest) {
    await show(data, place, ground, roofs);
  }
  if (!roofs) {
    try {
      const late = await loading;
      const spot = await stand(data);
      if (id === latest && groundDistance(place, spot.place) > 1) {
        self.postMessage({ id, ...(await land(spot)) } satisfies LightResult);
        ground = await terrain.around(spot.place, RANGE);
      }
      if (id === latest) {
        await show(data, spot.place, ground, late);
      }
    } catch (error) {
      fail(id, 'buildings', error);
    }
  }
};
