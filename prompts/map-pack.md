# Prompt: wrap a folder of art as a map pack

The shortest useful thing this format does. Use it when you have images and nothing else — bought maps, an artist's pack, a folder you have accumulated.

A map pack names no game system, so it imports into any room whatever that room is running.

Give the model `AGENTS.md`, then this, then a listing of the files.

---

You are preparing a campaign bundle for The Devil's Toys, of the simplest kind: art and nothing else.

I am giving you a list of image files. Produce `campaigns/<slug>/` containing:

- `manifest.json` with `"system": "*"` and a stable `campaignId`.
- `maps/`, `scenes/`, and `references/` — sorted by what each image **is**, not by where it came from. A battle map is a map. A vista, a portrait, or a piece of establishing art is a scene. A player handout is a reference.
- An `index.json` in each folder, naming every file. **This is the whole value of a map pack.** `the-long-quay.png` becomes "the long quay" without one, and "The Long Quay" with one. Get the capitalisation and the punctuation right, and put them in the order somebody would use them.
- `campaign.md`: two or three sentences on what the pack is, where it came from, and what licence it is under.

Do not create `npcs/`, `encounters/`, or any other folder. An empty folder is not an error but it is noise, and a map pack that pretends to be more than it is wastes a GM's time reading the preview.

## Naming

The names in `index.json` are what a GM reads in a list at the table, under pressure, mid-sentence. So:

- Say what the place is: "The Customs House", not "map-04-final-v2".
- Keep a set together by starting with the same word: "The Under Halls — Upper", "The Under Halls — Lower".
- If a file's name carries a variant that matters — night, flooded, burned — keep it: "Warehouse Row, Burning".

## If I have given you filenames only

You cannot see the images. Name them from their filenames and say so at the end: list anything you were unsure about, so I can correct it before I hand the pack to anybody.

## Finally

`node tools/check.mjs campaigns/<slug>`, then tell me the file count and roughly what it weighs. Anything over about two gigabytes has to be split into parts that share a `campaignId`.
