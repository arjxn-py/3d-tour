# Make a tour for Jupytour

A tour is one file in `examples`. When it is merged, it opens in the online demo at `https://arjxn-py.github.io/jupytour/lab/index.html?path=<name>.jGIS`, so anyone can take it without installing anything.

This guide is only about tours. To change the code, see [Contributing](README.md#contributing).

## Steps

1. Ask the person which place they know well. Suggest three ideas, each as a question that standing there answers, such as "What could the emperor see from his prison?"
2. Copy `examples/agra.jGIS` to `examples/<name>.jGIS`. Use lowercase letters and hyphens in the name.
3. Change the stops and the opening view, as described below.
4. Take the tour yourself or with the person, and fix what is wrong.
5. Show the person the result. Open a pull request only after they say yes.

## The stops

They are in `metadata.jupytourPlaces`. It is a list written as a JSON **string**, so encode it twice. Every stop has:

| Field | What it is |
| --- | --- |
| `name` | What people read on the card, at most 80 characters |
| `kind` | One of the kinds below. It decides where you stand |
| `lng`, `lat` | The middle of the building, or the exact spot, with 5 decimals |
| `text` | What visitors should know, at most 600 characters. One or two short sentences are best |
| `title` | Optional. The exact title of the article in the English Wikipedia, for the photo and the link |
| `bearing` | Optional. Where you look: 0 is north, 90 is east |

- **Buildings** are `Tower`, `Arch`, `Castle`, `Palace`, `Church`, `Mosque`, `Temple`, `Monastery`, `Place of worship`, `Tomb`, `Lighthouse`, `Museum`, `Theatre`, `Landmark` and `Monument`. Without a `bearing` you stand in front and look at it. When there is no good spot in front, you stand on the roof. With a `bearing` you stand on its roof and look that way.
- **`Peak` and `Cliff`** put you on the highest point close by.
- **`Canyon`, `Fjord`, `Glacier`, `Lake`, `National park` and `Waterfall`** put you on high ground around it.
- **`Street` and `Square`** put you where the view along the street is long.
- **`Garden`, `Park`, `Bridge`, `Viewpoint` and `My place`** put you on the exact spot.

## The opening view

Set `latitude`, `longitude` and `bearing` in `options` to the first thing people should see. Keep it close to the first stop. Leave the rest of the file as it is.

## Rules

- Use 3 to 8 stops, close enough together to see one from another.
- Look up every coordinate and every fact. Do not write them from memory. Coordinates in Wikipedia can be rough, so compare them with OpenStreetMap. Put your sources in the pull request.
- Only write that something is in sight, or hidden, after you stood there in Jupytour and saw it. Trees are not in the data.
- Write short sentences in your own words. Do not copy Wikipedia.
- Add one file and change nothing else.

## Take the tour

```bash
pip install jupytour
jupyter lab examples/<name>.jGIS
```

Press **Take the tour**, go through every stop, and press **Stand here** at each one.
