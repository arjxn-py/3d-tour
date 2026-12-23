import asyncio
import json
import math
import time
import uuid
from dataclasses import dataclass, replace

from .terrain import EYE, MAX_LATITUDE, MAX_LIFT, RANGE, Place, ground_distance

MAX_TEXT = 280


@dataclass
class Marker:
    id: str
    name: str
    place: Place

    def to_json(self):
        return {
            "id": self.id,
            "name": self.name,
            "lng": self.place.lng,
            "lat": self.place.lat,
        }


@dataclass
class Person(Marker):
    bearing: float

    def to_json(self):
        return {
            **super().to_json(),
            "bearing": self.bearing,
            "lift": self.place.lift,
        }


@dataclass
class Note(Marker):
    text: str
    at: float

    def to_json(self):
        return {**super().to_json(), "text": self.text, "at": self.at}


class Notes:
    def __init__(self, file):
        self._file = file
        self._by_document = {}
        if file.exists():
            for document, notes in json.loads(file.read_text()).items():
                self._by_document[document] = [
                    Note(
                        note["id"],
                        note["name"],
                        Place(note["lng"], note["lat"]),
                        note["text"],
                        note["at"],
                    )
                    for note in notes
                ]

    def of(self, document):
        return self._by_document.get(document, [])

    def add(self, document, person, text):
        ground = replace(person.place, lift=EYE)
        note = Note(uuid.uuid4().hex, person.name, ground, text, time.time())
        self._by_document.setdefault(document, []).append(note)
        self._save()

    def remove(self, document, person, identity):
        self._by_document[document] = [
            note
            for note in self.of(document)
            if note.id != identity or note.name != person.name
        ]
        self._save()

    def _save(self):
        content = {
            name: [note.to_json() for note in notes]
            for name, notes in self._by_document.items()
        }
        self._file.parent.mkdir(parents=True, exist_ok=True)
        draft = self._file.with_suffix(".tmp")
        draft.write_text(json.dumps(content, indent=2))
        draft.replace(self._file)


class World:
    """The people in one document. Each of them only hears about what they can see."""

    def __init__(self, document, terrain, notes, log):
        self._document = document
        self._terrain = terrain
        self._notes = notes
        self._log = log
        self._people = {}
        self._last_sight = {}
        self._stale = False
        self._refreshing = False

    async def receive(self, client, name, data):
        message = _parse(data)
        if message is None:
            client.send({"type": "failed", "reason": "That message was not understood."})
            return
        try:
            await self._handle(client, name, message)
        except Exception as error:
            self._report(client, error)

    async def leave(self, client):
        self._people.pop(client, None)
        self._last_sight.pop(client, None)
        await self._refresh()

    async def _handle(self, client, name, message):
        person = self._people.get(client)
        if message["type"] == "stand":
            identity = person.id if person else uuid.uuid4().hex
            self._people[client] = Person(
                identity, name, message["place"], message["bearing"]
            )
            await self._refresh()
        elif person and message["type"] == "say":
            await self._say(client, person, message["text"])
        elif person and message["type"] == "leave":
            self._notes.add(self._document, person, message["text"])
            await self._refresh()
        elif person:
            self._notes.remove(self._document, person, message["id"])
            await self._refresh()

    async def _say(self, client, speaker, text):
        said = {"type": "said", "id": speaker.id, "name": speaker.name, "text": text}
        others = [(c, p) for c, p in self._people.items() if c is not client]
        sees = await asyncio.gather(
            *(self._terrain.can_see(speaker.place, p.place) for _, p in others)
        )
        for (other, _), visible in zip(others, sees):
            if visible:
                other.send(said)
        client.send({**said, "heardBy": sum(sees)})

    async def _refresh(self):
        self._stale = True
        if self._refreshing:
            return
        self._refreshing = True
        try:
            while self._stale:
                self._stale = False
                people = list(self._people.items())
                await asyncio.gather(*(self._show(*entry) for entry in people))
        finally:
            self._refreshing = False

    async def _show(self, client, person):
        try:
            others = [p for p in self._people.values() if p.id != person.id]
            people, hidden_people = await self._split(person, others)
            notes, hidden_notes = await self._split(
                person, self._notes.of(self._document)
            )
        except Exception as error:
            self._report(client, error)
            return
        sight = {
            "people": people,
            "notes": [{**note, "mine": note["name"] == person.name} for note in notes],
            "hiddenPeople": hidden_people,
            "hiddenNotes": hidden_notes,
        }
        if client in self._people and sight != self._last_sight.get(client):
            self._last_sight[client] = sight
            client.send({"type": "sight", "id": person.id, "sight": sight})

    async def _split(self, person, targets):
        near = [t for t in targets if ground_distance(person.place, t.place) <= RANGE]
        sees = await asyncio.gather(
            *(self._terrain.can_see(person.place, target.place) for target in near)
        )
        seen = [
            {**target.to_json(), "roof": await self._terrain.roof(target.place)}
            for target, visible in zip(near, sees)
            if visible
        ]
        return seen, len(near) - len(seen)

    def _report(self, client, error):
        self._log.error("Line of sight failed", exc_info=error)
        client.send(
            {
                "type": "failed",
                "reason": "Something went wrong on the server. Move or try again.",
            }
        )


def _parse(data):
    try:
        message = json.loads(data)
    except ValueError:
        return None
    if not isinstance(message, dict):
        return None
    kind = message.get("type")
    if kind == "stand":
        lng, lat = message.get("lng"), message.get("lat")
        bearing, lift = message.get("bearing"), message.get("lift")
        if (
            _within(lng, 180)
            and _within(lat, MAX_LATITUDE)
            and _within(bearing, 360)
            and _within(lift, MAX_LIFT)
            and lift >= EYE
        ):
            return {"type": kind, "place": Place(lng, lat, lift), "bearing": bearing}
    elif kind in ("say", "leave"):
        text = message.get("text")
        if isinstance(text, str) and text.strip():
            return {"type": kind, "text": text.strip()[:MAX_TEXT]}
    elif kind == "remove" and isinstance(message.get("id"), str):
        return {"type": kind, "id": message["id"]}
    return None


def _within(value, limit):
    return (
        isinstance(value, (int, float))
        and not isinstance(value, bool)
        and math.isfinite(value)
        and abs(value) <= limit
    )
