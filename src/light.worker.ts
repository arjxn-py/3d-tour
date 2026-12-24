import { BUILT_RANGE, Buildings, FINE } from './buildings';
import type { Climb } from './highlights';
import { MONUMENTS } from './monuments';
import type { Light } from './scenery';
import {
  RANGE,
  TILE,
  TILE_TIMEOUT,
  TILE_URL,
  Terrain,
  ZOOM,
  decodeTerrarium,
  groundDistance,
  highest,
  metresPerPixel,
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
  cell: number;
  climb?: Climb;
  targets: (Place & { name: string; climb?: Climb })[];
}

export interface Footing {
  place: Place;
  height: number;
  roof: number;
}

export type LightResult = { id: number } & (
  | Footing
  | (Footing & {
      hiddenMonuments: string[];
      inSight: (Spot | undefined)[];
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

async function roofsAround(place: Place, reach: number, patience: number) {
  const late = new Promise<undefined>(resolve => setTimeout(resolve, patience));
  return Promise.race([buildings.around(place, reach).catch(() => undefined), late]);
}

async function stand(place: Place, climb?: Climb): Promise<Place> {
  if (!climb) {
    return place;
  }
  if (climb !== 'roof') {
    return terrain.summitNear(place, REACH[climb]);
  }
  const roofs = await roofsAround(place, ROOF_REACH, ROOF_PATIENCE.climbing);
  return roofs ? highest(place, ROOF_REACH, FINE, roofs) : place;
}

function roofAt(place: Place, roofs?: TileWindow): number {
  const { x, y } = project(place);
  return roofs?.cell(Math.floor(x * FINE), Math.floor(y * FINE)) ?? 0;
}

let roof = 0;

async function footing(place: Place): Promise<Footing> {
  const [height, roofs] = await Promise.all([
    terrain.height(place),
    roofsAround(place, 0, ROOF_PATIENCE.standing)
  ]);
  roof = roofAt(place, roofs);
  return { place, height, roof };
}

async function show(
  { id, lift, cell, targets }: LightRequest,
  place: Place,
  ground: TileWindow,
  roofs?: TileWindow
) {
  const sight = lookFrom(place, lift, cell, ground, roofs, roof);
  const near = await light(sight.near);
  const far = await light(sight.far, sight.near);
  const { height } = sight;
  roof = sight.roof;
  const hiddenMonuments = MONUMENTS.filter(
    monument => !isSeen(sight, monument, monument.footprint)
  ).map(({ name }) => name);
  const inSight = targets.map(({ name, climb, ...target }) => {
    if (groundDistance(place, target) > RANGE - REACH.peak) {
      return undefined;
    }
    const monument = MONUMENTS.find(monument => monument.name === name);
    const summit = climb === 'peak' ? highest(target, REACH.peak, 1, ground) : target;
    const { lng, lat } = monument ?? summit;
    const spot = { lng, lat };
    const isBuilt = roofs && groundDistance(place, spot) < BUILT_RANGE - TOP_REACH;
    const top = isBuilt ? highest(spot, TOP_REACH, FINE, roofs) : spot;
    return isSeen(sight, top) || isSeen(sight, spot, monument?.footprint ?? AROUND)
      ? { ...spot, roof: monument?.height ?? (isBuilt ? roofAt(top, roofs) : 0) }
      : undefined;
  });
  const result: LightResult = { id, place, height, roof, hiddenMonuments, inSight, near, far };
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
  const { id, cell, climb } = data;
  latest = id;
  let place: Place;
  let ground: TileWindow;
  try {
    place = await stand(data.place, climb);
    if (cell === 1) {
      self.postMessage({ id, ...(await footing(place)) } satisfies LightResult);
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
      if (id === latest) {
        await show(data, place, ground, late);
      }
    } catch (error) {
      fail(id, 'buildings', error);
    }
  }
};
