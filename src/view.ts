import type { CustomLayerInterface, CustomRenderMethodInput, Map as MapLibre } from 'maplibre-gl';

import { EARTH_RADIUS, type Place } from './terrain';

const GLOBE_RADIUS = 6_371_008.8;
const STEP = 1e-4;

export type Spot = Place & { lift?: number; roof?: number };

export interface OnScreen {
  x: number;
  y: number;
  shown: boolean;
}

type Matrix = ArrayLike<number>;

function times(m: Matrix, x: number, y: number, z: number): number[] {
  return [0, 1, 3].map(row => m[row] * x + m[row + 4] * y + m[row + 8] * z + m[row + 12]);
}

export class View {
  readonly map: MapLibre;
  readonly layer: CustomLayerInterface = {
    id: 'line-of-sight-view',
    type: 'custom',
    render: (_, { defaultProjectionData }) => {
      this.projection = defaultProjectionData;
    }
  };
  private projection?: CustomRenderMethodInput['defaultProjectionData'];

  constructor(map: MapLibre) {
    this.map = map;
  }

  onScreen({ lng, lat, lift = 0, roof = 0 }: Spot): OnScreen {
    const ground = this.map.queryTerrainElevation({ lng, lat }) ?? 0;
    return this.project(lng, lat, ground + roof + lift);
  }

  north({ lng, lat }: Place, tilt: number): number {
    const ground = this.map.queryTerrainElevation({ lng, lat }) ?? 0;
    const here = this.project(lng, lat, ground);
    const there = this.project(lng, lat + STEP, ground);
    const up = (here.y - there.y) / Math.cos((tilt * Math.PI) / 180);
    return (Math.atan2(there.x - here.x, up) * 180) / Math.PI;
  }

  private project(lng: number, lat: number, altitude: number): OnScreen {
    if (!this.projection) {
      return { x: 0, y: 0, shown: false };
    }
    const { mainMatrix, fallbackMatrix, projectionTransition, clippingPlane } = this.projection;
    const { clientWidth, clientHeight } = this.map.getContainer();
    const lambda = (lng * Math.PI) / 180;
    const phi = (lat * Math.PI) / 180;
    const middle = (this.map.getCenter().lat * Math.PI) / 180;
    const flat = times(
      fallbackMatrix,
      0.5 + lambda / (2 * Math.PI),
      0.5 - Math.atanh(Math.sin(phi)) / (2 * Math.PI),
      altitude / (2 * Math.PI * EARTH_RADIUS * Math.cos(middle))
    );
    const radius = 1 + altitude / GLOBE_RADIUS;
    const sphere = [
      Math.sin(lambda) * Math.cos(phi) * radius,
      Math.sin(phi) * radius,
      Math.cos(lambda) * Math.cos(phi) * radius
    ];
    const round = times(mainMatrix, sphere[0], sphere[1], sphere[2]);
    const [x, y, w] = flat.map((value, i) => value + (round[i] - value) * projectionTransition);
    const facing = sphere.reduce((sum, value, i) => sum + value * clippingPlane[i], clippingPlane[3]);
    return {
      x: ((x / w + 1) / 2) * clientWidth,
      y: ((1 - y / w) / 2) * clientHeight,
      shown: w > 0 && (projectionTransition === 0 || facing >= 0)
    };
  }
}
