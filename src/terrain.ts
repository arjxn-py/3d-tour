export interface Place {
  lng: number;
  lat: number;
}

export interface Point {
  x: number;
  y: number;
}

export type TileLoader = (x: number, y: number) => Promise<Float32Array>;

export const ZOOM = 11;
export const TILE = 512;
export const TILE_TIMEOUT = 20_000;
export const RANGE = 30_000;
const LOWEST_LAND = -500;
export const EYE = 10;
export const MAX_LIFT = 3000;
export const MAX_LATITUDE = 72;
export const TILE_URL = 'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp';

export const WORLD = TILE * 2 ** ZOOM;
export const EARTH_RADIUS = 6_378_137;
const REFRACTION = 0.13;
const BEND = (1 - REFRACTION) / (2 * EARTH_RADIUS);
const MAX_TILES = 120;

export function project({ lng, lat }: Place): Point {
  const sin = Math.sin((lat * Math.PI) / 180);
  return {
    x: ((lng + 180) / 360) * WORLD,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * WORLD
  };
}

export function unproject({ x, y }: Point): Place {
  return {
    lng: (x / WORLD) * 360 - 180,
    lat: (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / WORLD))) * 180) / Math.PI
  };
}

export function metresPerPixel(lat: number): number {
  return (2 * Math.PI * EARTH_RADIUS * Math.cos((lat * Math.PI) / 180)) / WORLD;
}

export function curvature(distance: number): number {
  return distance * distance * BEND;
}

export function decodeTerrarium(rgba: ArrayLike<number>): Float32Array {
  const heights = new Float32Array(TILE * TILE);
  for (let i = 0; i < heights.length; i++) {
    const metres = rgba[i * 4] * 256 + rgba[i * 4 + 1] + rgba[i * 4 + 2] / 256 - 32768;
    heights[i] = metres < LOWEST_LAND ? 0 : metres;
  }
  return heights;
}

export function tileUrl(url: string, zoom: number, x: number, y: number): string {
  return url.replace('{z}', `${zoom}`).replace('{x}', `${x}`).replace('{y}', `${y}`);
}

function shortestDx(from: number, to: number): number {
  const dx = to - from;
  return dx - WORLD * Math.round(dx / WORLD);
}

export function groundDistance(a: Place, b: Place): number {
  const from = project(a);
  const to = project(b);
  const pixels = Math.hypot(shortestDx(from.x, to.x), to.y - from.y);
  return pixels * metresPerPixel((a.lat + b.lat) / 2);
}

export function bearing(a: Place, b: Place): number {
  const from = project(a);
  const to = project(b);
  const degrees = (Math.atan2(shortestDx(from.x, to.x), from.y - to.y) * 180) / Math.PI;
  return (degrees + 360) % 360;
}

export function moved(from: Place, degrees: number, metres: number): Place {
  const { x, y } = project(from);
  const pixels = metres / metresPerPixel(from.lat);
  const angle = (degrees * Math.PI) / 180;
  const point = { x: x + Math.sin(angle) * pixels, y: y - Math.cos(angle) * pixels };
  return unproject({ ...point, x: (point.x + WORLD) % WORLD });
}

export class Tiles {
  private readonly count: number;
  private readonly load: TileLoader;
  private readonly tiles = new Map<string, Promise<Float32Array>>();

  constructor(zoom: number, load: TileLoader) {
    this.count = 2 ** zoom;
    this.load = load;
  }

  tile(x: number, y: number): Promise<Float32Array> {
    const { count } = this;
    const column = ((x % count) + count) % count;
    const row = Math.min(count - 1, Math.max(0, y));
    const key = `${column}/${row}`;
    let tile = this.tiles.get(key);
    if (tile) {
      this.tiles.delete(key);
    } else {
      tile = this.load(column, row).catch(() => this.load(column, row));
      tile.catch(() => this.tiles.delete(key));
    }
    this.tiles.set(key, tile);
    if (this.tiles.size > MAX_TILES) {
      this.tiles.delete(this.tiles.keys().next().value!);
    }
    return tile;
  }

  async window(minX: number, minY: number, maxX: number, maxY: number): Promise<TileWindow> {
    const left = Math.floor((minX - 1) / TILE);
    const top = Math.floor((minY - 1) / TILE);
    const columns = Math.floor((maxX + 1) / TILE) - left + 1;
    const rows = Math.floor((maxY + 1) / TILE) - top + 1;
    const tiles = await Promise.all(
      Array.from({ length: columns * rows }, (_, i) =>
        this.tile(left + (i % columns), top + Math.floor(i / columns))
      )
    );
    return new TileWindow(tiles, left, top, columns);
  }

  around(place: Place, metres: number): Promise<TileWindow> {
    const { x, y } = project(place);
    const pixels = this.count / 2 ** ZOOM;
    const reach = metres / metresPerPixel(place.lat) + 2;
    return this.window(
      (x - reach) * pixels, (y - reach) * pixels, (x + reach) * pixels, (y + reach) * pixels
    );
  }
}

export class Terrain extends Tiles {
  constructor(load: TileLoader) {
    super(ZOOM, load);
  }

  async height(place: Place): Promise<number> {
    const { x, y } = project(place);
    return (await this.window(x, y, x, y)).at(x, y);
  }

  async summitNear(place: Place, reach: number): Promise<Place> {
    return highest(place, reach, 1, await this.around(place, reach));
  }
}

export function highest(place: Place, reach: number, fine: number, heights: TileWindow): Place {
  const { x, y } = project(place);
  const centre = { x: Math.floor(x * fine), y: Math.floor(y * fine) };
  const radius = Math.ceil((reach / metresPerPixel(place.lat)) * fine);
  let summit = centre;
  for (let row = centre.y - radius; row <= centre.y + radius; row++) {
    for (let column = centre.x - radius; column <= centre.x + radius; column++) {
      if (heights.cell(column, row) > heights.cell(summit.x, summit.y)) {
        summit = { x: column, y: row };
      }
    }
  }
  return summit === centre
    ? place
    : unproject({ x: (summit.x + 0.5) / fine, y: (summit.y + 0.5) / fine });
}

export class TileWindow {
  private readonly tiles: Float32Array[];
  private readonly left: number;
  private readonly top: number;
  private readonly columns: number;

  constructor(tiles: Float32Array[], left: number, top: number, columns: number) {
    this.tiles = tiles;
    this.left = left;
    this.top = top;
    this.columns = columns;
  }

  at(x: number, y: number): number {
    const px = Math.floor(x - 0.5);
    const py = Math.floor(y - 0.5);
    const fx = x - 0.5 - px;
    const fy = y - 0.5 - py;
    const upper = this.cell(px, py) * (1 - fx) + this.cell(px + 1, py) * fx;
    const lower = this.cell(px, py + 1) * (1 - fx) + this.cell(px + 1, py + 1) * fx;
    return upper * (1 - fy) + lower * fy;
  }

  cell(px: number, py: number): number {
    const column = Math.floor(px / TILE) - this.left;
    const row = Math.floor(py / TILE) - this.top;
    return this.tiles[row * this.columns + column][(py & (TILE - 1)) * TILE + (px & (TILE - 1))];
  }
}
