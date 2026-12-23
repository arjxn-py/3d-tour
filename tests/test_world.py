import asyncio
import json
import logging

import pytest

from jupytergis_line_of_sight.world import Notes, World

VIEW = {"type": "stand", "lng": 2.2945, "lat": 48.8584, "bearing": 0, "lift": 10}


class Terrain:
    def __init__(self, visible=True):
        self.visible = visible

    async def can_see(self, a, b):
        await asyncio.sleep(0)
        return self.visible

    async def roof(self, place):
        return 0


class Client:
    def __init__(self):
        self.received = []

    def send(self, message):
        self.received.append(message)

    @property
    def sight(self):
        return [m for m in self.received if m["type"] == "sight"][-1]["sight"]


@pytest.fixture
def file(tmp_path):
    return tmp_path / "notes.json"


def world_of(file, terrain=None):
    return World("map.jGIS", terrain or Terrain(), Notes(file), logging.getLogger())


async def stand(world, client, name, **changes):
    await world.receive(client, name, json.dumps({**VIEW, **changes}))


def names(markers):
    return [marker["name"] for marker in markers]


def test_people_see_each_other_until_one_leaves(file):
    async def run():
        world, first, second = world_of(file), Client(), Client()
        await stand(world, first, "User 1")
        await stand(world, second, "User 2")
        assert names(first.sight["people"]) == ["User 2"]
        assert names(second.sight["people"]) == ["User 1"]
        await world.leave(second)
        assert first.sight["people"] == []

    asyncio.run(run())


def test_hidden_people_are_only_counted(file):
    async def run():
        world, first, second = world_of(file, Terrain(visible=False)), Client(), Client()
        await stand(world, first, "User 1")
        await stand(world, second, "User 2")
        assert first.sight["people"] == []
        assert first.sight["hiddenPeople"] == 1
        await world.receive(second, "User 2", json.dumps({"type": "say", "text": "Hello"}))
        assert not [m for m in first.received if m["type"] == "said"]

    asyncio.run(run())


def test_moving_twice_at_once_does_not_show_people_to_themselves(file):
    async def run():
        world, first, second = world_of(file), Client(), Client()
        await stand(world, first, "User 1")
        await asyncio.gather(
            stand(world, second, "User 2"),
            stand(world, first, "User 1", bearing=90),
            stand(world, first, "User 1", bearing=180),
        )
        seen = [m["sight"]["people"] for m in first.received if m["type"] == "sight"]
        assert all(names(people) in ([], ["User 2"]) for people in seen)

    asyncio.run(run())


def test_leaving_while_someone_moves_does_not_stop_updates(file):
    async def run():
        world, first, second, third = world_of(file), Client(), Client(), Client()
        await stand(world, first, "User 1")
        await stand(world, second, "User 2")
        await asyncio.gather(stand(world, first, "User 1", bearing=90), world.leave(second))
        await stand(world, third, "User 3")
        assert names(first.sight["people"]) == ["User 3"]

    asyncio.run(run())


def test_notes_are_kept_and_only_their_author_removes_them(file):
    async def run():
        world, first, second = world_of(file), Client(), Client()
        await stand(world, first, "User 1")
        await stand(world, second, "User 2")
        await world.receive(first, "User 1", json.dumps({"type": "leave", "text": "Hi"}))
        (note,) = second.sight["notes"]
        assert (note["text"], note["mine"]) == ("Hi", False)
        assert [n.text for n in Notes(file).of("map.jGIS")] == ["Hi"]
        remove = json.dumps({"type": "remove", "id": note["id"]})
        await world.receive(second, "User 2", remove)
        assert len(second.sight["notes"]) == 1
        await world.receive(first, "User 1", remove)
        assert second.sight["notes"] == []

    asyncio.run(run())


@pytest.mark.parametrize(
    "message",
    [
        "not json",
        "[]",
        json.dumps({**VIEW, "lng": "2"}),
        json.dumps({**VIEW, "lat": 89}),
        json.dumps({**VIEW, "lift": 1}),
        json.dumps({"type": "say", "text": "  "}),
    ],
)
def test_bad_messages_are_refused(file, message):
    client = Client()
    asyncio.run(world_of(file).receive(client, "User 1", message))
    assert [m["type"] for m in client.received] == ["failed"]
