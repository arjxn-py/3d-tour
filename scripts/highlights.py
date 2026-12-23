"""Rebuild the famous places in highlights/ from Wikidata (CC0)."""

import csv
import io
import json
import math
import shutil
import time
import urllib.parse
import urllib.request
from collections import Counter, defaultdict
from pathlib import Path

WIKIDATA = "https://query.wikidata.org/sparql"
FOLDER = Path(__file__).parent.parent / "highlights"
ZOOM = 5

# The number of Wikipedia languages, in slices small enough for the time limit of the service.
FAME = [range(100, 400), range(60, 100), range(45, 60), range(40, 45)]
FAME += [range(35, 40), range(30, 35)]
FAME += [[fame] for fame in range(29, 4, -1)]

# The first kind that fits is the one shown.
KINDS = {
    "Peak": "Q8502 Q8072 Q207326",
    "Waterfall": "Q34038",
    "Canyon": "Q150784",
    "Glacier": "Q35666",
    "Fjord": "Q45776",
    "Cave": "Q35509",
    "Cliff": "Q107679",
    "Beach": "Q40080",
    "Arch": "Q143912",
    "Palace": "Q16560",
    "Castle": "Q23413 Q57831 Q751876 Q1785071",
    "Church": "Q16970 Q2977",
    "Mosque": "Q32815",
    "Temple": "Q44539",
    "Monastery": "Q44613",
    "Place of worship": "Q1370598",
    "Tomb": "Q381885 Q162875",
    "Lighthouse": "Q39715",
    "Bridge": "Q12280",
    "Tower": "Q12518 Q11303",
    "Ancient site": "Q839954",
    "Theatre": "Q24354 Q153562 Q1060829",
    "Museum": "Q33506",
    "Monument": "Q4989906 Q5003624 Q1779653",
    "Garden": "Q1107656 Q167346",
    "Zoo": "Q43501",
    "Theme park": "Q194195 Q2416723",
    "National park": "Q46169",
    "Park": "Q22698",
    "Square": "Q174782",
    "Street": "Q79007",
    "Stadium": "Q483110",
    "Sports venue": "Q1076486",
    "Dam": "Q12323",
    "Lake": "Q23397",
    "Viewpoint": "Q6017969",
    "Landmark": "Q570116 Q2319498 Q811979",
}

# Towns, stations, airports, schools and hospitals are well known without being sights.
DULL = "Q486972 Q55488 Q55485 Q1248784 Q3918 Q16917 Q3914 Q159719 Q34442 Q728937 Q15324 Q62447"

# Athens is also tagged as an ancient city, but it is not one sight.
TOWNS = "Q15284 Q1549591"

DESTROYED = "http://www.wikidata.org/entity/Q19860854"

# Football fans write about their stadium in every language.
OVERRATED = {"Stadium": 0.4, "Sports venue": 0.4}

PREFIXES = """
PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX wikibase: <http://wikiba.se/ontology#>
PREFIX schema: <http://schema.org/>
"""

CLASSES = """SELECT DISTINCT ?class WHERE {{
  VALUES ?top {{ {tops} }} ?class wdt:P279* ?top
}}"""

PLACES = """SELECT ?item ?place ?fame ?class ?title ?gone WHERE {{
  VALUES ?fame {{ {fame} }}
  ?item wikibase:sitelinks ?fame ; wdt:P625 ?place ; wdt:P31 ?class .
  ?article schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?title .
  OPTIONAL {{ ?item wdt:P576 ?gone }}
}}"""


def ask(query):
    start = time.monotonic()
    request = urllib.request.Request(
        WIKIDATA,
        urllib.parse.urlencode({"query": PREFIXES + query}).encode(),
        {"Accept": "text/csv", "User-Agent": "places-builder/1.0"},
    )
    with urllib.request.urlopen(request, timeout=300) as response:
        rows = list(csv.DictReader(io.StringIO(response.read().decode())))
    # A query that runs out of time still answers 200, and ends with an error in place of rows.
    if rows and None in rows[-1].values():
        raise TimeoutError("The answer was cut off, so ask for less at once")
    time.sleep(1 + time.monotonic() - start)
    return rows


def subclasses(tops):
    query = CLASSES.format(tops=" ".join(f"wd:{top}" for top in tops.split()))
    return {row["class"] for row in ask(query)}


def places_of(fame):
    return ask(PLACES.format(fame=" ".join(map(str, fame))))


def choose(rows, kinds, dull, towns):
    classes = defaultdict(set)
    found = {}
    for row in rows:
        classes[row["item"]].add(row["class"])
        found[row["item"]] = row
    for item, row in found.items():
        if classes[item] & towns or not row["place"].startswith("Point("):
            continue
        kind = next((kind for kind, group in kinds.items() if classes[item] & group), None)
        if kind is None or (kind == "Landmark" and classes[item] & dull):
            continue
        # An older end date is about the abbey or the city, whose walls often still stand.
        destroyed = DESTROYED in classes[item] and kind != "Monastery"
        if "1900" <= row["gone"] < "3000" or (destroyed and row["gone"]):
            continue
        lng, lat = map(float, row["place"][6:-1].split())
        fame = round(int(row["fame"]) * OVERRATED.get(kind, 1))
        if abs(lat) < 85:
            yield [row["title"], kind, round(lng, 5), round(lat, 5), fame]


def tile(lng, lat):
    count = 2**ZOOM
    y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2
    return int((lng + 180) / 360 * count) % count, min(count - 1, int(y * count))


def save(places):
    tiles = defaultdict(list)
    for place in sorted(places, key=lambda place: -place[4]):
        tiles[tile(place[2], place[3])].append(place)
    shutil.rmtree(FOLDER, ignore_errors=True)
    FOLDER.mkdir()
    for (x, y), here in tiles.items():
        text = json.dumps(here, ensure_ascii=False, separators=(",", ":"))
        (FOLDER / f"{x}-{y}.json").write_text(text + "\n")


def main():
    kinds = {kind: subclasses(tops) for kind, tops in KINDS.items()}
    dull, towns = subclasses(DULL), subclasses(TOWNS)
    rows = [row for fame in FAME for row in places_of(fame)]
    places = list(choose(rows, kinds, dull, towns))
    save(places)
    print(f"{len(places)} places", Counter(place[1] for place in places))


if __name__ == "__main__":
    main()
