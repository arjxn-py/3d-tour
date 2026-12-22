import asyncio
import io

import mapbox_vector_tile
import numpy as np
import pytest
from PIL import Image

from jupytergis_line_of_sight.terrain import (
    FINE,
    TILE,
    Place,
    Terrain,
    _decode,
    _draw_buildings,
)

HERE = Place(6.86, 45.92)
THERE = Place(6.90, 45.92)
BETWEEN = Place(6.88, 45.92)


def square(start, end):
    corners = [(start, start), (end, start), (end, end), (start, end), (start, start)]
    return "POLYGON ((" + ", ".join(f"{x} {y}" for x, y in corners) + "))"


def strip(scale, height):
    column = int(BETWEEN.project()[0] * scale)

    async def fetch(x, y):
        tile = np.zeros((TILE, TILE), dtype=np.float32)
        if x == column // TILE:
            tile[:, column % TILE - 2 : column % TILE + 3] = height
        return tile

    return fetch


def terrain(ridge=0, roof=0):
    return Terrain(strip(1, ridge), strip(FINE, roof))


@pytest.mark.parametrize("ridge, visible", [(0, True), (200, False)])
def test_a_ridge_hides_what_is_behind_it(ridge, visible):
    there = asyncio.run(terrain(ridge).can_see(HERE, THERE))
    back = asyncio.run(terrain(ridge).can_see(THERE, HERE))
    assert there == back == visible


def test_a_building_hides_the_street_but_not_the_view_from_above_it():
    city = terrain(roof=30)
    assert not asyncio.run(city.can_see(HERE, THERE))
    above = [Place(place.lng, place.lat, 60) for place in (HERE, THERE)]
    assert asyncio.run(city.can_see(*above))


def test_far_away_is_out_of_sight():
    assert not asyncio.run(terrain().can_see(HERE, Place(8, 45.92, 3000)))


def test_a_failed_tile_is_fetched_again():
    calls = []

    async def ground(x, y):
        calls.append((x, y))
        if len(calls) == 1:
            raise OSError("offline")
        return np.zeros((TILE, TILE), dtype=np.float32)

    async def buildings(x, y):
        return np.zeros((TILE, TILE), dtype=np.float32)

    async def run():
        world = Terrain(ground, buildings)
        with pytest.raises(OSError):
            await world.can_see(HERE, THERE)
        assert await world.can_see(HERE, THERE)

    asyncio.run(run())


@pytest.mark.parametrize("metres, expected", [(4808, 4808), (-432, -432), (-9000, 0)])
def test_heights_below_the_sea(metres, expected):
    value = metres + 32768
    image = io.BytesIO()
    Image.new("RGB", (TILE, TILE), (value // 256, value % 256, 0)).save(image, "PNG")
    assert (_decode(image.getvalue()) == expected).all()


def test_buildings_without_a_height_are_flat():
    layer = {
        "name": "building",
        "features": [
            {"geometry": square(0, 800), "properties": {}},
            {"geometry": square(1600, 2400), "properties": {"render_height": 30}},
        ],
    }
    roofs = _draw_buildings(mapbox_vector_tile.encode([layer]))
    assert roofs.max() == 30
    assert (roofs > 0).sum() == pytest.approx((800 * TILE / 4096) ** 2, rel=0.05)
