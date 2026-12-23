import json
from pathlib import Path

import pytest

FILES = sorted((Path(__file__).parent.parent / "highlights").glob("*.json"))
FAMOUS = {
    "Taj Mahal": (78.04, 27.17),
    "Eiffel Tower": (2.29, 48.86),
    "Machu Picchu": (-72.55, -13.16),
    "Mount Everest": (86.93, 27.99),
    "Sydney Opera House": (151.21, -33.86),
}


@pytest.fixture(scope="module")
def places():
    return [place for file in FILES for place in json.loads(file.read_text())]


def test_every_place_can_be_shown(places):
    assert len(places) > 100_000
    for name, kind, lng, lat, fame in places:
        assert name and kind and fame > 0
        assert -180 <= lng <= 180 and -90 <= lat <= 90


@pytest.mark.parametrize("name", FAMOUS)
def test_famous_places_are_where_they_should_be(places, name):
    lng, lat = FAMOUS[name]
    assert any(
        place[0] == name and abs(place[2] - lng) < 0.05 and abs(place[3] - lat) < 0.05
        for place in places
    )


def test_places_that_are_gone_are_left_out(places):
    names = {place[0] for place in places}
    assert not names & {"Bastille", "Tuileries Palace", "Old St Paul's Cathedral"}
    assert "Fountains Abbey" in names
