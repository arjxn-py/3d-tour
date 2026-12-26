import { VectorTile, classifyRings } from '@mapbox/vector-tile';
import { fromVectorTileJs } from '@maplibre/vt-pbf';
import { PbfReader } from 'pbf';
import type { Map as MapLibre, RequestTransformFunction } from 'maplibre-gl';

import { covers, type Ring } from './buildings';
import { MONUMENTS, type Monument } from './monuments';
import { metresPerPixel, project, TILE_TIMEOUT, WORLD } from './terrain';

const TILE_PATH = /\/planet\/latest\/(\d+)\/(\d+)\/(\d+)\.pbf$/;
const BUILDINGS_FROM = 13;
const LAYERS = 3;
const TRIES = 5;
const PAUSE = 2000;

async function download(url: string): Promise<ArrayBuffer> {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(TILE_TIMEOUT * attempt) });
      return await response.arrayBuffer();
    } catch (error) {
      if (attempt === TRIES) {
        throw error;
      }
      await new Promise(resolve => setTimeout(resolve, PAUSE));
    }
  }
}

function footprint(monument: Monument, z: number, x: number, y: number, extent: number): Ring {
  const centre = project(monument);
  const scale = metresPerPixel(monument.lat);
  const tile = 2 ** z / WORLD;
  return monument.footprint.map(([east, north]) => ({
    x: ((centre.x + east / scale) * tile - x) * extent,
    y: ((centre.y - north / scale) * tile - y) * extent
  }));
}

function mostlyInside(polygon: Ring, footprints: Ring[]): boolean {
  const inside = polygon.filter(({ x, y }) => footprints.some(ring => covers([ring], x, y)));
  return inside.length * 2 > polygon.length;
}

function withoutMonuments(data: ArrayBuffer, z: number, x: number, y: number): BlobPart[] {
  const { building } = new VectorTile(new PbfReader(data)).layers;
  if (!building) {
    return [data];
  }
  const { version, name, extent, length } = building;
  const footprints = MONUMENTS.map(monument => footprint(monument, z, x, y, extent)).filter(
    ring => ring.some(point => Math.max(Math.abs(point.x), Math.abs(point.y)) < extent * 2)
  );
  const features = Array.from({ length }, (_, i) => {
    const { type, properties, id } = building.feature(i);
    const rings = classifyRings(building.feature(i).loadGeometry())
      .filter(([outline]) => !mostlyInside(outline, footprints))
      .flat();
    return { type, properties, id, extent, loadGeometry: () => rings };
  }).filter(feature => feature.loadGeometry().length);
  const kept = { version, name, extent, length: features.length, feature: (i: number) => features[i] };
  const layers: BlobPart[] = [];
  const reader = new PbfReader(data);
  while (reader.pos < reader.length) {
    const start = reader.pos;
    const tag = reader.readVarint();
    const end = reader.readVarint() + reader.pos;
    if (tag >> 3 === LAYERS && new VectorTile(new PbfReader(data.slice(start, end))).layers.building) {
      layers.push(new Uint8Array(fromVectorTileJs({ layers: { building: kept } })));
    } else {
      layers.push(data.slice(start, end));
    }
    reader.pos = end;
  }
  return layers;
}

export function replaceMonuments(map: MapLibre): () => void {
  const before = map.getTransformRequest();
  const urls = new Map<string, Promise<string>>();
  const hasMonument = (z: number, x: number, y: number) =>
    MONUMENTS.some(monument => {
      const ring = footprint(monument, z, x, y, 1);
      const xs = ring.map(point => point.x);
      const ys = ring.map(point => point.y);
      return Math.min(...xs) < 1 && Math.max(...xs) > 0 && Math.min(...ys) < 1 && Math.max(...ys) > 0;
    });
  const edit = async (url: string, z: number, x: number, y: number) => {
    const data = await download(url);
    const parts = hasMonument(z, x, y) ? withoutMonuments(data, z, x, y) : [data];
    return URL.createObjectURL(new Blob(parts));
  };
  const transform: RequestTransformFunction = (url, type) => {
    const [z, x, y] = TILE_PATH.exec(url)?.slice(1).map(Number) ?? [];
    if (!(z >= BUILDINGS_FROM)) {
      return before?.(url, type);
    }
    let edited = urls.get(url);
    if (!edited) {
      edited = edit(url, z, x, y);
      edited.catch(() => urls.delete(url));
      urls.set(url, edited);
    }
    return edited.then(url => ({ url }));
  };
  map.setTransformRequest(transform);
  return () => {
    map.setTransformRequest(before);
    urls.forEach(url => url.then(URL.revokeObjectURL).catch(() => {}));
  };
}
