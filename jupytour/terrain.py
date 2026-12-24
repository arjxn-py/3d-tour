import asyncio
import io
import math
from collections import OrderedDict
from dataclasses import dataclass

import mapbox_vector_tile
import numpy as np
from PIL import Image
from tornado.httpclient import AsyncHTTPClient

ZOOM = 11
TILE = 512
WORLD = TILE * 2**ZOOM
TILE_URL = "https://tiles.mapterhorn.com/{z}/{x}/{y}.webp"
OSM_URL = "https://tiles.openfreemap.org/planet/latest/{z}/{x}/{y}.pbf"
OSM_ZOOM = 14
FINE = 2 ** (OSM_ZOOM - ZOOM)
BUILT_RANGE = 2000
TILE_TIMEOUT = 20
MAX_TILES = 120

RANGE = 30_000
EYE = 10
LOWEST_LAND = -500
MAX_LIFT = 3000
MAX_LATITUDE = 72
EARTH_RADIUS = 6_378_137
REFRACTION = 0.13
BEND = (1 - REFRACTION) / (2 * EARTH_RADIUS)


@dataclass(frozen=True)
class Place:
    lng: float
    lat: float
    lift: float = EYE

    def project(self):
        sin = math.sin(math.radians(self.lat))
        x = (self.lng + 180) / 360 * WORLD
        y = (0.5 - math.log((1 + sin) / (1 - sin)) / (4 * math.pi)) * WORLD
        return x, y


def _shortest_dx(start, end):
    dx = end - start
    return dx - WORLD * math.floor(dx / WORLD + 0.5)


def ground_distance(a, b):
    ax, ay = a.project()
    bx, by = b.project()
    latitude = math.radians((a.lat + b.lat) / 2)
    metres_per_pixel = 2 * math.pi * EARTH_RADIUS * math.cos(latitude) / WORLD
    return math.hypot(_shortest_dx(ax, bx), by - ay) * metres_per_pixel


async def fetch_tile(x, y):
    url = TILE_URL.format(z=ZOOM, x=x, y=y)
    response = await AsyncHTTPClient().fetch(
        url, request_timeout=TILE_TIMEOUT, raise_error=False
    )
    if response.code == 404:
        return np.zeros((TILE, TILE), dtype=np.float32)
    response.rethrow()
    return await asyncio.to_thread(_decode, response.body)


def _decode(body):
    red, green, blue = np.moveaxis(
        np.asarray(Image.open(io.BytesIO(body)).convert("RGB"), dtype=np.float32), 2, 0
    )
    metres = red * 256 + green + blue / 256 - 32768
    return np.where(metres < LOWEST_LAND, 0, metres)


async def fetch_buildings(x, y):
    url = OSM_URL.format(z=OSM_ZOOM, x=x, y=y)
    response = await AsyncHTTPClient().fetch(url, request_timeout=TILE_TIMEOUT)
    return await asyncio.to_thread(_draw_buildings, response.body)


def _draw_buildings(body):
    roofs = np.zeros((TILE, TILE), dtype=np.float32)
    layers = mapbox_vector_tile.decode(body, default_options={"y_coord_down": True})
    layer = layers.get("building", {"features": []})
    for building in layer["features"]:
        properties, geometry = building["properties"], building["geometry"]
        if properties.get("hide_3d"):
            continue
        rings = geometry["coordinates"]
        if geometry["type"] == "MultiPolygon":
            rings = [ring for polygon in rings for ring in polygon]
        _fill(roofs, rings, TILE / layer["extent"], properties.get("render_height") or 0)
    return roofs


def _fill(roofs, rings, scale, height):
    rings = [np.asarray(ring) * scale for ring in rings]
    ax, ay = np.concatenate([ring[:-1] for ring in rings]).T
    bx, by = np.concatenate([ring[1:] for ring in rings]).T
    first, last = _cell(np.minimum(ay, by)), _cell(np.maximum(ay, by))
    rows = last - first
    if not rows.any():
        return
    edge = np.repeat(np.arange(len(rows)), rows)
    row = first[edge] + np.arange(len(edge)) - np.repeat(rows.cumsum() - rows, rows)
    x = ax[edge] + (row + 0.5 - ay[edge]) / (by - ay)[edge] * (bx - ax)[edge]
    top, bottom = row.min(), row.max() + 1
    crossings = np.zeros((bottom - top, TILE + 1), dtype=np.int32)
    np.add.at(crossings, (row - top, _cell(x)), 1)
    inside = crossings[:, :TILE].cumsum(axis=1) % 2
    np.maximum(roofs[top:bottom], inside * height, out=roofs[top:bottom], casting="same_kind")


def _cell(position):
    return np.clip(np.ceil(position - 0.5), 0, TILE).astype(np.int64)


class _Tiles:
    def __init__(self, zoom, fetch):
        self._count = 2**zoom
        self._fetch = fetch
        self._tiles = OrderedDict()

    async def cells(self, column, row):
        tile_x = column // TILE % self._count
        tile_y = np.clip(row // TILE, 0, self._count - 1)
        keys = sorted(set(zip(tile_x.tolist(), tile_y.tolist())))
        tiles = await asyncio.gather(*(self._tile(*key) for key in keys))
        values = np.empty(len(column))
        for (x, y), tile in zip(keys, tiles):
            here = (tile_x == x) & (tile_y == y)
            values[here] = tile[row[here] % TILE, column[here] % TILE]
        return values

    async def _tile(self, x, y):
        key = (x, y)
        if key not in self._tiles:
            self._tiles[key] = asyncio.ensure_future(self._fetch(x, y))
            if len(self._tiles) > MAX_TILES:
                self._tiles.popitem(last=False)
        self._tiles.move_to_end(key)
        try:
            return await asyncio.shield(self._tiles[key])
        except Exception:
            self._tiles.pop(key, None)
            raise


class Terrain:
    def __init__(self, fetch=fetch_tile, fetch_buildings=fetch_buildings):
        self._ground = _Tiles(ZOOM, fetch)
        self._buildings = _Tiles(OSM_ZOOM, fetch_buildings)

    async def roof(self, place):
        x, y = place.project()
        return float((await self._roofs(np.array([x]), np.array([y])))[0])

    async def can_see(self, a, b):
        return await self.clearance(a, b) >= 0

    async def clearance(self, a, b):
        distance = ground_distance(a, b)
        if distance > RANGE:
            return -math.inf
        start, end = sorted((a, b), key=lambda place: (place.lng, place.lat))
        start_x, start_y = start.project()
        end_x, end_y = end.project()
        dx = _shortest_dx(start_x, end_x)
        dy = end_y - start_y
        steps = math.ceil(math.hypot(dx, dy) * FINE)
        if steps < 2:
            return math.inf
        t = np.arange(steps + 1) / steps
        x, y = start_x + dx * t, start_y + dy * t
        ground = await self._heights(x, y)
        built = np.minimum(t, 1 - t) * distance <= BUILT_RANGE
        ground[built] += await self._roofs(x[built], y[built])
        eye = ground[0] + start.lift
        sight = eye + (ground[-1] + end.lift - eye) * t
        bulge = t * (1 - t) * distance**2 * BEND
        return float((sight - ground - bulge)[1:-1].min())

    async def _heights(self, x, y):
        left = np.floor(x - 0.5).astype(np.int64)
        top = np.floor(y - 0.5).astype(np.int64)
        fx = x - 0.5 - left
        fy = y - 0.5 - top
        cells = self._ground.cells
        upper = await cells(left, top) * (1 - fx)
        upper += await cells(left + 1, top) * fx
        lower = await cells(left, top + 1) * (1 - fx)
        lower += await cells(left + 1, top + 1) * fx
        return upper * (1 - fy) + lower * fy

    async def _roofs(self, x, y):
        column = np.floor(x * FINE).astype(np.int64)
        row = np.floor(y * FINE).astype(np.int64)
        return await self._buildings.cells(column, row)
