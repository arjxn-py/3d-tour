import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';

import { TILE, TILE_TIMEOUT, Tiles, ZOOM, tileUrl, type Point } from './terrain';

export const OSM_URL = 'https://tiles.openfreemap.org/planet/latest/{z}/{x}/{y}.pbf';
export const OSM_ZOOM = 14;
export const BUILT_RANGE = 2000;

export const FINE = 2 ** (OSM_ZOOM - ZOOM);

export type Ring = Point[];

export function covers(rings: Ring[], x: number, y: number): boolean {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i++) {
      const [a, b] = [ring.at(i - 1)!, ring[i]];
      if (a.y > y !== b.y > y && x < a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x)) {
        inside = !inside;
      }
    }
  }
  return inside;
}

function fill(rings: Ring[], scale: number, paint: (cell: number) => void): void {
  const cell = (position: number) => Math.min(TILE, Math.max(0, Math.ceil(position * scale - 0.5)));
  const crossings = new Map<number, number[]>();
  for (const ring of rings) {
    for (let i = 1; i < ring.length; i++) {
      const [a, b] = [ring[i - 1], ring[i]];
      const last = cell(Math.max(a.y, b.y));
      for (let row = cell(Math.min(a.y, b.y)); row < last; row++) {
        const y = (row + 0.5) / scale;
        const column = cell(a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x));
        const columns = crossings.get(row);
        if (columns) {
          columns.push(column);
        } else {
          crossings.set(row, [column]);
        }
      }
    }
  }
  for (const [row, columns] of crossings) {
    columns.sort((a, b) => a - b);
    for (let i = 1; i < columns.length; i += 2) {
      for (let column = columns[i - 1]; column < columns[i]; column++) {
        paint(row * TILE + column);
      }
    }
  }
}

async function roofs(x: number, y: number): Promise<Float32Array> {
  const url = tileUrl(OSM_URL, OSM_ZOOM, x, y);
  const response = await fetch(url, { signal: AbortSignal.timeout(TILE_TIMEOUT) });
  if (!response.ok) {
    throw new Error(`Building tile ${x}/${y} failed with ${response.status}`);
  }
  const tile = new VectorTile(new PbfReader(await response.arrayBuffer()));
  const heights = new Float32Array(TILE * TILE);
  const layer = tile.layers.building;
  for (let i = 0; i < (layer?.length ?? 0); i++) {
    const building = layer.feature(i);
    const { hide_3d, render_height } = building.properties;
    if (!hide_3d) {
      fill(building.loadGeometry(), TILE / layer.extent, cell => {
        heights[cell] = Math.max(heights[cell], Number(render_height));
      });
    }
  }
  return heights;
}

export class Buildings extends Tiles {
  constructor() {
    super(OSM_ZOOM, roofs);
  }
}
