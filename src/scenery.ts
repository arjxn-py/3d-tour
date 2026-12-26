import type {
  ExpressionSpecification,
  GeoJSONSource,
  ImageSource,
  LayerSpecification,
  Map as MapLibre,
  Source
} from 'maplibre-gl';

import { OSM_URL, OSM_ZOOM } from './buildings';
import type { Stop } from './highlights';
import type { Models } from './models';
import { TILE, TILE_URL } from './terrain';
import { replaceMonuments } from './tiles';
import type { View } from './view';

const PREFIX = 'jupytour-';
const GROUND = `${PREFIX}ground`;
const SHADE = `${PREFIX}shade`;
const OSM = `${PREFIX}osm`;
const NEAR = `${PREFIX}near`;
const FAR = `${PREFIX}far`;
export const BUILDINGS = `${PREFIX}buildings`;
export const LANDMARKS = `${PREFIX}landmarks`;
const SATELLITE = `${PREFIX}satellite`;
export const PEAKS = `${PREFIX}peaks`;
export const NAMES = [LANDMARKS, PEAKS];

const TOWNS = `${PREFIX}towns`;
const MODELS = `${PREFIX}models`;

const TOP = [FAR, NEAR, SHADE, BUILDINGS, MODELS, TOWNS, PEAKS, LANDMARKS];

export interface Light {
  image: ImageBitmap;
  coordinates: [[number, number], [number, number], [number, number], [number, number]];
}

export interface Lights {
  near: Light;
  far: Light;
}

export interface Imagery {
  url: string;
  attribution: string;
  maxZoom: number;
}

// MapLibre's globe centres the map at sea level instead of on the terrain, so it is only used from far away.
const FLAT_ZOOM = 8;

// JupyterGIS keeps raster tiles at one zoom level, which asks for 100,000 of them when looking at the horizon.
const ZOOM_LEVELS_ON_SCREEN = 9;

// MapLibre skips a tile when you look up from above its highest point, which is averaged away in less detailed tiles.
const LOWEST_DETAIL = 5;

// From this zoom level on, Esri has other photos with other colours, so the two should not meet close by.
// The distance is a part of the world's width: up to the horizon would take thousands of tiles.
const DETAILED = 12;
const CLOSE_BY = 0.002;

// On the map, the light on the ground shows through the buildings.
const SEE_THROUGH = 0.6;

const OSM_ATTRIBUTION =
  '<a href="https://openfreemap.org">OpenFreeMap</a> <a href="https://www.openmaptiles.org/">© OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const IMAGERY_TILE = 256;
const WALLS = ['#e2dcd2', '#d4ccc0', '#ebe7df', '#cbc6be', '#d8cdbd', '#bfc0bf'];
const COLOURFUL = 0.35;
const EMPTY = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
const NAME: ExpressionSpecification = [
  'coalesce', ['get', 'name_en'], ['get', 'name:latin'], ['get', 'name']
];

// The last digit of an id is the kind of OpenStreetMap object, so it is the same for most buildings.
const WALL: ExpressionSpecification = [
  'to-color', ['at', ['%', ['floor', ['/', ['coalesce', ['id'], 0], 10]], WALLS.length], ['literal', WALLS]]
];

const dem = {
  type: 'raster-dem' as const,
  tiles: [TILE_URL],
  tileSize: TILE,
  maxzoom: 12,
  encoding: 'terrarium' as const,
  attribution: '<a href="https://mapterhorn.com/attribution">© Mapterhorn</a>'
};

const label = {
  'text-color': '#f4ecf3',
  'text-halo-color': '#232a50',
  'text-halo-width': 1.4
};

// On terrain, MapLibre keeps the first frame of an opacity change, so the change cannot be gradual.
const INSTANT = { 'raster-fade-duration': 0, 'raster-opacity-transition': { duration: 0 } };

const LAYERS: LayerSpecification[] = [
  { id: `${PREFIX}night`, type: 'background', paint: { 'background-color': '#b9c6cf' } },
  {
    id: `${PREFIX}relief`,
    type: 'color-relief',
    source: SHADE,
    paint: {
      'color-relief-color': [
        'interpolate', ['linear'], ['elevation'],
        0, '#8fae7b', 900, '#7f9e69', 1700, '#97a272', 2300, '#a89f86', 2900, '#a29c97', 3400, '#e6eaef', 4800, '#ffffff'
      ]
    }
  },
  {
    id: `${PREFIX}water`,
    type: 'fill',
    source: OSM,
    'source-layer': 'water',
    paint: { 'fill-color': '#5f93bf' }
  },
  {
    id: SATELLITE,
    type: 'raster',
    source: SATELLITE,
    layout: { visibility: 'none' },
    paint: { 'raster-fade-duration': 150, 'raster-brightness-min': 0.06, 'raster-saturation': 0.1 }
  },
  { id: FAR, type: 'raster', source: FAR, paint: INSTANT },
  { id: NEAR, type: 'raster', source: NEAR, paint: INSTANT },
  {
    id: SHADE,
    type: 'hillshade',
    source: SHADE,
    paint: {
      'hillshade-exaggeration': 0.25,
      'hillshade-shadow-color': '#1f2430',
      'hillshade-highlight-color': 'rgba(255, 255, 255, 0.5)',
      'hillshade-accent-color': '#1f2430'
    }
  },
  {
    id: BUILDINGS,
    type: 'fill-extrusion',
    source: OSM,
    'source-layer': 'building',
    minzoom: 13,
    filter: ['!', ['to-boolean', ['get', 'hide_3d']]],
    paint: {
      'fill-extrusion-color': [
        'interpolate', ['linear'], COLOURFUL, 0, WALL, 1, ['to-color', ['get', 'colour'], WALL]
      ],
      'fill-extrusion-opacity': SEE_THROUGH,
      'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 0],
      'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0]
    }
  },
  {
    id: TOWNS,
    type: 'symbol',
    source: OSM,
    'source-layer': 'place',
    filter: ['in', ['get', 'class'], ['literal', ['city', 'town', 'village']]],
    layout: {
      'text-field': NAME,
      'text-font': ['Noto Sans Regular'],
      'text-size': 12
    },
    paint: { ...label, 'text-opacity': 0.75 }
  },
  {
    id: PEAKS,
    type: 'symbol',
    source: OSM,
    'source-layer': 'mountain_peak',
    filter: ['has', 'name'],
    layout: {
      'text-field': ['concat', '▲\n', NAME],
      'text-font': ['Noto Sans Italic'],
      'text-size': 13,
      'text-anchor': 'top',
      'text-padding': 10,
      'text-offset': [0, -0.6],
      'symbol-sort-key': ['get', 'rank']
    },
    paint: label
  },
  {
    id: LANDMARKS,
    type: 'symbol',
    source: LANDMARKS,
    layout: {
      'text-field': ['get', 'name'],
      'text-font': ['Noto Sans Regular'],
      'text-size': 15,
      'text-max-width': 8,
      'text-padding': 6,
      'symbol-sort-key': ['get', 'order']
    },
    paint: label
  }
];

export function shine(map: MapLibre, { near, far }: Lights): void {
  map.getSource<ImageSource>(NEAR)?.updateImage(near);
  map.getSource<ImageSource>(FAR)?.updateImage(far);
}

export function showLight(map: MapLibre, shown: boolean): void {
  [NEAR, FAR].forEach(id => map.setPaintProperty(id, 'raster-opacity', shown ? 1 : 0));
  map.setPaintProperty(BUILDINGS, 'fill-extrusion-opacity', shown ? SEE_THROUGH : 1);
}

export function showLandmarks(map: MapLibre, shown: boolean): void {
  map.setPaintProperty(LANDMARKS, 'text-opacity', shown ? 1 : 0);
}

export function showHighlights(map: MapLibre, highlights: Stop[]): void {
  map.getSource<GeoJSONSource>(LANDMARKS)?.setData({
    type: 'FeatureCollection',
    features: highlights.map(({ name, lng, lat }, order) => ({
      type: 'Feature',
      properties: { name, order },
      geometry: { type: 'Point', coordinates: [lng, lat] }
    }))
  });
}

function isRaster(map: MapLibre, id: string): boolean {
  return !id.startsWith(PREFIX) && map.getLayer(id)!.type === 'raster';
}

export function hasImagery(map: MapLibre): boolean {
  return map.getLayersOrder().some(id => isRaster(map, id) && !map.getLayer(id)!.isHidden(map.getZoom()));
}

export function showSatellite(map: MapLibre, shown: boolean): void {
  const order = map.getLayersOrder().filter(id => id !== SATELLITE);
  const highest = order.findLastIndex(id => isRaster(map, id));
  if (highest >= 0) {
    map.moveLayer(SATELLITE, order[highest + 1]);
  }
  map.setLayoutProperty(SATELLITE, 'visibility', shown ? 'visible' : 'none');
}

export interface SceneryOptions {
  imagery: Imagery;
  canRaise(): boolean;
  isGlobe(): boolean;
}

export function addScenery(
  { map, layer }: View,
  models: Models,
  { imagery, canRaise, isGlobe }: SceneryOptions
): () => void {
  const restoreMonuments = replaceMonuments(map);
  const before = { glyphs: map.getGlyphs(), sky: map.getSky(), light: map.getLight(), terrain: map.getTerrain() };
  const tileZooms = new Map<Source, Source['calculateTileZoom']>();
  const [lowest] = map.getLayersOrder();

  const ground = () => {
    if (!map.getTerrain()) {
      map.setTerrain({ source: GROUND, exaggeration: 1 });
    }
  };
  const bend = (globe: boolean) => {
    const type = globe ? 'globe' : 'mercator';
    if ((map.getProjection()?.type ?? 'mercator') !== type) {
      map.setProjection({ type });
    }
  };
  const flatten = () => bend(isGlobe() && map.getZoom() < FLAT_ZOOM);
  const settle = () => {
    const order = map.getLayersOrder();
    if (canRaise() && order.slice(-TOP.length).join() !== TOP.join()) {
      TOP.forEach(id => map.moveLayer(id));
    }
    for (const id of order) {
      const source = map.getSource(map.getLayer(id)!.source);
      if (source?.type === 'raster' && !tileZooms.has(source)) {
        tileZooms.set(source, source.calculateTileZoom);
        map.setSourceTileLodParams(ZOOM_LEVELS_ON_SCREEN, 3, source.id);
      }
    }
  };

  map.setGlyphs('https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf');
  map.addSource(GROUND, { ...dem, minzoom: LOWEST_DETAIL });
  map.addSource(SHADE, dem);
  for (const id of [NEAR, FAR]) {
    map.addSource(id, {
      type: 'image',
      url: EMPTY,
      coordinates: [[0, 1], [1, 1], [1, 0], [0, 0]]
    });
  }
  map.addSource(OSM, {
    type: 'vector',
    tiles: [OSM_URL],
    maxzoom: OSM_ZOOM,
    attribution: OSM_ATTRIBUTION
  });
  map.addSource(LANDMARKS, {
    type: 'geojson',
    data: {
      type: 'FeatureCollection',
      features: []
    }
  });
  map.addSource(SATELLITE, {
    type: 'raster',
    tiles: [imagery.url],
    tileSize: IMAGERY_TILE / Math.min(2, Math.max(1, window.devicePixelRatio)),
    maxzoom: imagery.maxZoom,
    attribution: imagery.attribution
  });
  map.addLayer(layer, lowest);
  LAYERS.forEach(layer => map.addLayer(layer, TOP.includes(layer.id) ? undefined : lowest));
  map.addLayer(models.layer, TOWNS);
  settle();
  const satellite = map.getSource(SATELLITE)!;
  const tileZoom = satellite.calculateTileZoom!;
  satellite.calculateTileZoom = (centre, distance, ...rest) => {
    const zoom = tileZoom(centre, distance, ...rest);
    return Math.round(centre) < DETAILED ? Math.min(zoom, DETAILED - 1)
      : distance < CLOSE_BY ? Math.max(zoom, DETAILED)
      : zoom;
  };
  flatten();
  map.setTerrain({ source: GROUND, exaggeration: 1 });
  map.setLight({ anchor: 'map', position: [1.5, 220, 44], color: '#fffaf2', intensity: 0.35 });
  map.setSky({
    'sky-color': '#6ea6dc',
    'horizon-color': '#dfeaf3',
    'fog-color': '#cbd9e6',
    'fog-ground-blend': 0.75,
    'horizon-fog-blend': 0.6,
    'sky-horizon-blend': 0.7,
    'atmosphere-blend': 0
  });
  const listeners = [
    map.on('terrain', ground),
    map.on('styledata', settle),
    map.on('zoom', flatten),
    map.on('projectiontransition', flatten)
  ];

  return () => {
    listeners.forEach(listener => listener.unsubscribe());
    if (map.getTerrain()?.source === GROUND) {
      const { terrain } = before;
      map.setTerrain(terrain && map.getSource(terrain.source) ? terrain : null);
    }
    bend(isGlobe());
    [...LAYERS, layer, models.layer].forEach(({ id }) => map.removeLayer(id));
    [GROUND, SHADE, NEAR, FAR, OSM, LANDMARKS, SATELLITE].forEach(id => map.removeSource(id));
    restoreMonuments();
    map.setGlyphs(before.glyphs);
    map.setSky(before.sky);
    map.setLight(before.light);
    tileZooms.forEach((tileZoom, source) => (source.calculateTileZoom = tileZoom));
  };
}
