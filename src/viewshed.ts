import { BUILT_RANGE, FINE } from './buildings';
import {
  EYE,
  RANGE,
  curvature,
  metresPerPixel,
  project,
  type Place,
  type Point,
  type TileWindow
} from './terrain';

export interface Viewshed {
  size: number;
  cell: number;
  left: number;
  top: number;
  visible: Uint8Array;
}

interface Sweep extends Viewshed {
  horizons: Float64Array;
}

export interface Sight {
  near: Viewshed;
  far: Viewshed;
  height: number;
  roof: number;
}

interface Eye extends Point {
  altitude: number;
  scale: number;
}

type Surface = (x: number, y: number) => number;

const HIDDEN = 1;
const VISIBLE = 2;

function sweep(eye: Eye, surface: Surface, range: number, cell: number, inner?: Sweep): Sweep {
  const radius = Math.floor(range / eye.scale / cell);
  const size = radius * 2 + 1;
  const grid = Math.min(cell, 1);
  const left = Math.floor(eye.x / grid) * grid - radius * cell;
  const top = Math.floor(eye.y / grid) * grid - radius * cell;
  const reached = new Uint8Array(size * size);
  const rays = Math.ceil(2 * Math.PI * radius);
  const horizons = new Float64Array(rays);
  const first = inner ? Math.ceil((inner.size * inner.cell) / 2 / cell) : 1;
  for (let ray = 0; ray < rays; ray++) {
    const angle = (ray / rays) * 2 * Math.PI;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    let horizon = inner
      ? inner.horizons[Math.floor((ray / rays) * inner.horizons.length)]
      : -Infinity;
    for (let step = first; step <= radius; step++) {
      const x = eye.x + dx * step * cell;
      const y = eye.y + dy * step * cell;
      const distance = step * cell * eye.scale;
      const ground = surface(x, y) - curvature(distance) - eye.altitude;
      const i = Math.floor((y - top) / cell) * size + Math.floor((x - left) / cell);
      const seen = (ground + EYE) / distance >= horizon ? VISIBLE : HIDDEN;
      reached[i] = Math.max(reached[i], seen);
      horizon = Math.max(horizon, ground / distance);
    }
    horizons[ray] = horizon;
  }
  reached[radius * size + radius] = VISIBLE;
  // The rays miss some cells, which then take after a neighbour.
  const visible = reached.map((seen, i) =>
    (seen || reached[i - 1] || reached[i + 1]) === VISIBLE ? 1 : 0
  );
  return { size, cell, left, top, visible, horizons };
}

function copyInner(outer: Sweep, inner: Sweep): void {
  const middle = (outer.size - 1) / 2;
  const reach = Math.floor((inner.size * inner.cell) / 2 / outer.cell);
  for (let row = middle - reach; row <= middle + reach; row++) {
    for (let column = middle - reach; column <= middle + reach; column++) {
      const x = Math.floor((outer.left + (column + 0.5) * outer.cell - inner.left) / inner.cell);
      const y = Math.floor((outer.top + (row + 0.5) * outer.cell - inner.top) / inner.cell);
      if (x >= 0 && y >= 0 && x < inner.size && y < inner.size) {
        outer.visible[row * outer.size + column] |= inner.visible[y * inner.size + x];
      }
    }
  }
}

export function lookFrom(
  place: Place,
  lift: number,
  cell: number,
  ground: TileWindow,
  roofs: TileWindow | undefined,
  lastRoof: number
): Sight {
  const { x, y } = project(place);
  const roofAt = (x: number, y: number) =>
    roofs ? roofs.cell(Math.floor(x * FINE), Math.floor(y * FINE)) : 0;
  const height = ground.at(x, y);
  const roof = roofs ? roofAt(x, y) : lastRoof;
  const eye = { x, y, scale: metresPerPixel(place.lat), altitude: height + roof + lift };
  const near = sweep(eye, (x, y) => ground.at(x, y) + roofAt(x, y), BUILT_RANGE, cell / FINE);
  const far = sweep(eye, (x, y) => ground.at(x, y), RANGE, cell, near);
  copyInner(far, near);
  return { near, far, height, roof };
}
