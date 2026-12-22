"""Rebuild the famous places in highlights/ from Wikidata (CC0)."""

import csv
import io
import json
import math
import shutil
import urllib.parse
import urllib.request
from collections import Counter, defaultdict
from pathlib import Path

WIKIDATA = "https://query.wikidata.org/sparql"
QLEVER = "https://qlever.dev/api/wikidata"
FOLDER = Path(__file__).parent.parent / "highlights"
FAME = 5
ZOOM = 5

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
    "Dam": "Q12323",
    "Lake": "Q23397",
    "Viewpoint": "Q6017969",
    "Landmark": "Q570116 Q2319498 Q811979",
}

# Towns, stations, airports, schools and hospitals are well known without being sights.
DULL = "Q486972 Q55488 Q55485 Q1248784 Q3918 Q16917 Q3914 Q159719 Q34442 Q728937 Q15324"

# Football fans write about their stadium in every language.
OVERRATED = {"Stadium": 0.4}

PREFIXES = """
PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX wikibase: <http://wikiba.se/ontology#>
PREFIX schema: <http://schema.org/>
"""

CLASSES = """SELECT DISTINCT ?class WHERE {{
  VALUES ?top {{ {tops} }} ?class wdt:P279* ?top
}}"""

PLACES = f"""SELECT ?item ?place ?fame ?class WHERE {{
  ?item wdt:P625 ?place ; wikibase:sitelinks ?fame ; wdt:P31 ?class .
  FILTER(?fame >= {FAME})
}}"""

TITLES = f"""SELECT ?item ?title WHERE {{
  ?item wdt:P625 ?place ; wikibase:sitelinks ?fame .
  FILTER(?fame >= {FAME})
  ?article schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?title .
}}"""

GONE = f"""SELECT DISTINCT ?item WHERE {{
  ?item wdt:P576 ?gone ; wdt:P625 ?place ; wikibase:sitelinks ?fame .
  FILTER(?fame >= {FAME})
}}"""


def ask(endpoint, query):
    request = urllib.request.Request(
        endpoint,
        urllib.parse.urlencode({"query": PREFIXES + query}).encode(),
        {"Accept": "text/csv", "User-Agent": "jupytergis-line-of-sight highlights builder"},
    )
    with urllib.request.urlopen(request, timeout=300) as response:
        return list(csv.DictReader(io.StringIO(response.read().decode())))


def subclasses(tops):
    query = CLASSES.format(tops=" ".join(f"wd:{top}" for top in tops.split()))
    return {row["class"] for row in ask(WIKIDATA, query)}


def choose(rows, titles, gone, kinds, dull):
    classes = defaultdict(set)
    found = {}
    for row in rows:
        classes[row["item"]].add(row["class"])
        found[row["item"]] = row
    for item, row in found.items():
        if item in gone or item not in titles:
            continue
        kind = next((kind for kind, group in kinds.items() if classes[item] & group), None)
        if kind is None or (kind == "Landmark" and classes[item] & dull):
            continue
        lng, lat = map(float, row["place"][6:-1].split())
        fame = round(int(row["fame"]) * OVERRATED.get(kind, 1))
        if abs(lat) < 85:
            yield [titles[item], kind, round(lng, 5), round(lat, 5), fame]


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
    dull = subclasses(DULL)
    rows = ask(QLEVER, PLACES)
    titles = {row["item"]: row["title"] for row in ask(QLEVER, TITLES)}
    gone = {row["item"] for row in ask(QLEVER, GONE)}
    places = list(choose(rows, titles, gone, kinds, dull))
    save(places)
    print(f"{len(places)} places", Counter(place[1] for place in places))


if __name__ == "__main__":
    main()
