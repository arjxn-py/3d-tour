<p align="center"><img src="docs/logo.svg" width="112" alt="Jupytour logo"></p>
<h1 align="center">Jupytour</h1>
<p align="center"><b>Stand anywhere on Earth and see what you would see.</b></p>
<p align="center">A free, open source extension for <a href="https://jupyter.org">JupyterLab</a> and <a href="https://github.com/geojupyter/jupytergis">JupyterGIS</a>.</p>
<p align="center"><b><a href="https://arjxn-py.github.io/jupytour/lab/index.html?path=agra.jGIS">Try it in your browser</a></b>, nothing to install.</p>

<p align="center"><img src="docs/hero.webp" width="860" alt="From the roof of Agra Fort, the view zooms in on the Taj Mahal, two kilometres away"></p>

In 1658 the emperor who built the Taj Mahal was locked up in Agra Fort. What could he see from there? Pick the fort, press **Stand here**, and look: the Taj, 2 km away, across a bend in the river.

Jupytour turns a map into places you can stand in. It knows about 109,000 famous places, and it works out what is really in sight from each one, from the shape of the land and the buildings in the way.

## What you can do

- **Take a tour.** Go anywhere on the map and the famous places around you are listed, with photos and a short text. Press **Take the tour**.
- **See the real view.** Stand on a peak, a roof or a street. Drag to look around, scroll to zoom in, walk with the arrow keys. The famous places in sight have a name and a distance.
- **Make your own tour.** Star places or add any spot, write what visitors should know, and put the stops in order. The tour is saved inside the map file, so you can share it like any other file.
- **Go together.** People on the same map see each other only when they really could, and can talk or leave notes.

<p align="center"><img src="docs/tour.webp" width="860" alt="The tour of Agra, with the list of places on the left and a card about the Taj Mahal"></p>

<p align="center"><img src="docs/together.webp" width="860" alt="From the Arc de Triomphe, User 3 sees User 2 standing on top of the Eiffel Tower and says hello"></p>

## Why you can’t see Everest from Base Camp

<p align="center"><img src="docs/how-it-works.svg" width="860" alt="From Base Camp the line to the summit of Everest hits a ridge. From Kala Patthar it is clear."></p>

Jupytour draws a line from your eyes to every place nearby, and checks it against the land, the buildings and the curve of the Earth. This picture is made from the same data, so its heights can differ a little from the official ones. [Try both spots yourself](https://arjxn-py.github.io/jupytour/lab/index.html?path=everest.jGIS).

## Install

Jupytour is not on PyPI yet, so install it from this repository. You need Python 3.12 or newer, [Node.js](https://nodejs.org) and [pnpm](https://pnpm.io/installation).

```bash
git clone https://github.com/arjxn-py/jupytour.git
cd jupytour
pip install .
jupyter lab
```

This installs JupyterLab and JupyterGIS too.

## Use it

1. In the JupyterLab launcher, click **Jupytour**. You stand in Paris, in front of the Eiffel Tower. Drag to look around.
2. Press **Take the tour**, or **See the map**.
3. On the map, click a photo or any spot, and press **Stand here**. Press Esc to go back to the map.
4. Click **Paris** at the top left to pick another city or mountain, or to search for a place.
5. A tour has the whole window. Press **Show Jupyter** at the top right to bring back the menus and your files. It stays that way until you press **Hide Jupyter**.

Already have a JupyterGIS map? Open it and press **Jupytour** in its toolbar. Your layers and Jupyter stay as they are.

Three tours are ready to open in [`examples`](examples): [Agra](examples/agra.jGIS), [Everest](examples/everest.jGIS) and [Paris](examples/paris.jGIS).

## Good to know

- Buildings come from OpenStreetMap. Where nobody has mapped them, or their height, they are missing or flat.
- 51 landmarks, such as the Taj Mahal and the Eiffel Tower, have a detailed 3D model. The others are simple blocks.
- Trees are not part of the data, so a real view can be more blocked than the one you see here.
- You can stand anywhere between 72° north and 72° south. What is in sight is worked out up to 30 km away.
- The texts are in English.
- In the browser version you are on your own, and your places are gone when you close the page. Install Jupytour to keep them and to meet other people.

## Where the data comes from

| What | Source |
| --- | --- |
| Famous places | [Wikidata](https://www.wikidata.org), CC0 |
| Texts and photos of places | [Wikipedia](https://en.wikipedia.org), credited on each card |
| Land | [Mapterhorn](https://mapterhorn.com/attribution) |
| Buildings, names and water | [OpenStreetMap](https://www.openstreetmap.org/copyright), through [OpenFreeMap](https://openfreemap.org) |
| Search | [OpenStreetMap](https://www.openstreetmap.org/copyright), through [Nominatim](https://nominatim.org) |
| Satellite photos | [Esri World Imagery](https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9), under [Esri’s terms](https://www.esri.com/en-us/legal/terms/full-master-agreement) |
| Landmark models | [3D Model Repository](https://3dmr.eu), CC0 |

Photos of places in the pictures on this page: [Taj Mahal](https://commons.wikimedia.org/wiki/File:Taj_Mahal_%28Edited%29.jpeg) by Yann, edited by Jim Carter (CC BY-SA 4.0); [Arc de Triomphe](https://commons.wikimedia.org/wiki/File:Arc_de_Triomphe_-_Ao%C3%BBt_2026.jpg) by ZeusUpsistos (CC BY-SA 4.0); [Agra Fort](https://commons.wikimedia.org/wiki/File:Agra_Fort_2.jpg) by Argha1812 (CC BY-SA 3.0); [Itmad Ud Daulah](https://commons.wikimedia.org/wiki/File:I%27tim%C4%81d-ud-Daulah,_Agra.jpg) by Muhammad Mahdi Karim (GFDL 1.2); [Jama Mosque](https://commons.wikimedia.org/wiki/File:Jami_Masjid_-Agra_-Uttar_Pradesh_-IMG_0282.jpg) by Anupam Mukherjee (CC BY-SA 4.0); [Moti Masjid](https://commons.wikimedia.org/wiki/File:Moti_Masjid,Agra.jpg) by Darshanadakane (CC BY-SA 3.0); [Nagina Masjid](https://commons.wikimedia.org/wiki/File:NaginaMasjid.jpg) by China Crisis (CC BY-SA 3.0); [Chini Ka Rauza](https://commons.wikimedia.org/wiki/File:Chini_ki_Rauza_4.jpg) by Rangan Datta Wiki (CC BY-SA 4.0); [Mehtab Bagh](https://commons.wikimedia.org/wiki/File:Mehtab_Bagh_facing_Taj_Mahal.JPG) by g.kaustav (CC BY-SA 3.0).

Your browser asks these services for the parts of the map you look at. To use another source of satellite photos, open **Settings → Jupytour**.

If you share a map on a server, people on it can see where you stand when you are in their sight, and read notes left there.

## Contributing

Ideas, bugs and pull requests are welcome. To work on the code:

```bash
pnpm install
pip install -e ".[test]"
jupyter labextension develop . --overwrite
pnpm run build
pytest
```

The browser tests are in `ui-tests`:

```bash
cd ui-tests
pnpm install
pnpm exec playwright install chromium
pnpm test
```

`python scripts/highlights.py` downloads the famous places again. It takes about 20 minutes.

## License

[BSD 3-Clause](LICENSE)
