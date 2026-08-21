# Writing a campaign bundle

You are producing a **campaign bundle** for [The Devil's Toys](https://github.com/tpskowski/the-devils-toys): a zip of labelled folders that a GM imports into a room in one act. This file is the format. Follow it exactly — the importer refuses what it does not recognise rather than guessing, which is deliberate, and a bundle that is nearly right is a bundle that does not import.

Work in a directory under `campaigns/`, then run `node tools/check.mjs campaigns/<name>` until it is silent, then `node tools/build.mjs campaigns/<name>`.

## The three rules

1. **A folder's name is what makes its contents what they are.** `maps/` holds maps. There is no other declaration, and a folder whose name is not on the list below is refused by name.
2. **Every JSON file is optional and only ever adds detail.** A zip holding nothing but `maps/*.png` is a complete, valid campaign. Add `manifest.json` to name it, `index.json` to name its files, and so on.
3. **Nothing refers to anything by number.** An encounter names its map as `maps/the-keep.png` and its NPCs as `npcs/lady-vane.json` — the path inside the zip, exactly as written, including the extension. A path that does not resolve is refused, naming the file and the reference.

## The layout

```text
<campaign>/
├── manifest.json        what this is, and which game system it needs
├── campaign.md          prose about it, shown to the GM at import
├── room.json            a name, a theme, and which room features to switch on
├── calendar.json        the world's calendar
├── maps/                .png .jpg .jpeg .webp   (+ optional index.json)
├── scenes/              .png .jpg .jpeg .webp   (+ optional index.json)
├── references/          .png .jpg .jpeg .webp .md   (+ optional index.json)
├── audio/               .mp3 only               (+ optional index.json)
├── playlists/           one .json per playlist
├── npcs/                one .json per NPC
├── encounters/          one .json per prepared fight
├── items/               index.json only
├── hirelings/           one .json each, plus their portraits
├── assets/              one .json each, plus their portraits
├── obligations/         one .json per debt
└── tables/              one .json per random-table set
```

Nothing else. **No nested folders** — `maps/level-1/keep.png` is refused. No other files beside the four at the root.

That includes your own working files. The document you are adapting, a listing of the art you pulled out of it, notes to yourself — none of them have a folder, and each one is a refusal that names it. Keep them outside the campaign directory, or put the ones a GM would actually want into `references/` as Markdown. Everything inside the directory is either part of the bundle or a reason it will not import.

## Unknown fields are refused

Every JSON file below except `manifest.json` and `tables/*.json` is read **strictly**: a key that is not in its schema fails the import and names the file. Do not add `description`, `notes`, `id`, `tags`, or anything else you think would be helpful. If a piece of information has nowhere to go in these schemas, put it in `campaign.md` or in a field that is already prose (`notes`, `detail`).

## What you cannot know without asking

Three things are decided by the **game system** the room runs, not by you:

| Thing                         | Where it appears             | If you guess wrong                  |
| ----------------------------- | ---------------------------- | ----------------------------------- |
| NPC statblock field keys      | `npcs/*.json` → `statblock`  | The field is dropped and reported   |
| Character list keys           | `items/index.json` → `listKey` | The item is skipped and reported   |
| Encounter side ids            | `encounters/*.json` → `sides`, and each combatant's `side` | The side is skipped and reported |

**Ask for them, or leave them out.** An NPC with `"statblock": {}` is valid and useful; an encounter with no `sides` still gets every side its system declares. A campaign that avoids all three is **system-agnostic**, sets `"system": "*"` in its manifest, and imports into any room on any system — that is the safest thing to produce when nobody has told you which system this is for.

The reliable way to learn a system's vocabulary: the GM opens Room Config → Campaign → **Export this room** and sends you the zip. Its `npcs/`, `items/`, and `encounters/` are written in that system's own terms.

If the system repository is available, pass it to the checker as well:

```bash
node tools/check.mjs campaigns/<name> --system ../devils-toys-monolith
```

The checker then verifies the manifest id, statblock fields and value types,
item lists and retired catalogue ids, encounter sides and initiative model,
hireling support, and shared asset kinds against that repository's current
`system.json` and `items.json`. This verifies vocabulary; it does not decide how
another game's mechanics should be converted into it.

## The files

### `manifest.json`

Unknown keys are ignored here rather than refused, but do not rely on it.

```json
{
  "app": "devils-toys-campaign",
  "bundleVersion": 1,
  "campaignId": "sample-vaults-under-vane",
  "name": "The Vaults Under Vane",
  "version": "1.0",
  "system": "*",
  "exportedAt": "2026-08-18T00:00:00.000Z",
  "licenses": ["CC BY-SA 4.0"]
}
```

- `app` and `bundleVersion` are exactly these values.
- `campaignId` matches `^[a-z0-9][a-z0-9-]{0,63}$`. **It is the campaign's identity forever**: a room remembers what an import left, keyed on this, so a corrected version of the same campaign must keep the same `campaignId` or it will land as a second campaign beside the first. The examples in this repository prefix theirs `sample-` so they stand apart from real work; name yours for the campaign, not for this kit.
- `system` is a system id matching `^[a-z][a-z0-9-]{1,31}$`, or `"*"` for a campaign that needs none.
- `version` is free text and is shown to the GM. Move it on when you revise a campaign.

Without `manifest.json` the campaign is named after its zip file, needs no system, and gets a `campaignId` derived from that name — which is fine for a one-off map pack and wrong for anything you will revise.

### `campaign.md`

Plain Markdown, shown to the GM when they import. A paragraph or two: what this is, what it assumes, what to do first.

### `room.json` — strict

Every key optional.

```json
{
  "name": "The Vaults Under Vane",
  "theme": "grim",
  "calendarEnabled": true,
  "musicEnabled": true,
  "mapNotationEnabled": false
}
```

`theme` must be one of `heroic`, `digital`, `used`, `grim`, `shinji`, `production-type`. Anything else is dropped with a warning rather than refused.

These are applied only if the GM ticks the box, or automatically when a room is **made** from the bundle.

### `calendar.json`

Not strict, but every key below is required except `revision` and `segmentsPerDay`.

```json
{
  "year": 812,
  "month": 0,
  "day": 1,
  "segment": 0,
  "daysPerWeek": 7,
  "daysPerMonth": 30,
  "dayNames": ["Moonday", "Toilday", "Wealday", "Oathday", "Fireday", "Starday", "Sunday"],
  "monthNames": ["Frostfall", "Thaw", "Greening"],
  "segmentNames": ["Day", "Night"],
  "events": [{ "id": "bronze-fair", "name": "The Bronze Fair", "cadence": "holiday", "day": 3, "month": 1 }]
}
```

`month` and `segment` are **zero-based indexes** into `monthNames` and `segmentNames`; `day` starts at 1. Each event's `cadence` is one of `holiday`, `weekly`, `biweekly`, `monthly`, and `month` is omitted for events that are not annual.

### Media folders: `maps/`, `scenes/`, `references/`, `audio/`

Put the files in. That is enough — a file with no other mention is named after itself, so `the-keep.png` becomes "the keep".

To do better, add `index.json` — **strict**, and its order is the display order:

```json
{
  "files": [
    { "file": "the-keep.png", "name": "The Keep" },
    { "file": "under-halls.png", "name": "The Under Halls" }
  ]
}
```

`artist`, `title`, and `album` are also allowed, and are only meaningful under `audio/`. A named file the folder does not hold is refused. Files the index does not mention are kept, after the ones it does.

**A file must be what its extension says.** The importer reads the first bytes: a `.png` that is a JPEG is refused. Markdown must be UTF-8 with no NUL bytes, and belongs only in `references/`.

### `playlists/*.json` — strict

```json
{ "name": "Combat", "sortOrder": 0, "tracks": ["audio/dirge.mp3", "audio/the-march.mp3"] }
```

Every track is a path into `audio/`, and one that is not there is refused rather than dropped.

### `npcs/*.json` — strict

```json
{
  "name": "Lady Vane",
  "notes": "Keeps the gate. Will lie about the cellar.\n\nSpeaks first, always.",
  "statblock": { "hp": 8, "armor": 1 }
}
```

`notes` is Markdown and is where everything the schema has no field for belongs. `statblock` keys are the system's; `{}` is fine and an unknown key is dropped with a report rather than refusing the import.

An NPC carries no art. There is no `portrait` field here and adding one is refused — the commonest mistake when adapting a book full of character portraits. Put the picture in `references/`, name it in `references/index.json`, and let the NPC and the handout share a name. Only `hirelings/` and `assets/` carry portraits.

The **file name is the NPC's identity** for the rest of the bundle: encounters point at `npcs/lady-vane.json`.

### `encounters/*.json` — strict

```json
{
  "name": "The Gate",
  "notes": "They are expected. Vane stalls while the priest finishes the rite.",
  "individualInitiative": false,
  "map": "maps/the-keep.png",
  "zones": ["Gatehouse", "Courtyard"],
  "sides": [{ "side": "enemies", "initiative": null }],
  "combatants": [
    { "npc": "npcs/lady-vane.json", "name": "Lady Vane", "side": "enemies", "zone": "Gatehouse", "sortOrder": 0 },
    { "hireling": "hirelings/brann.json", "side": "party", "sortOrder": 1 }
  ]
}
```

- `map` is a path into `maps/` or `scenes/`.
- `zones` are names, and a combatant's `zone` must be one of them.
- Each combatant has **exactly one** of `npc` or `hireling`. Neither, or both, is refused.
- `name` overrides what the NPC is called in this fight; omit it to use the NPC's own name.
- `sides` and `side` are system vocabulary — omit them and each combatant lands on `enemies` (an NPC) or `party` (a hireling).
- **Characters never travel.** A campaign carries no people, so there is no way to put a player character in a prepared fight.

An imported encounter is always prepared, never running.

### `items/index.json` — strict

```json
{
  "added": [
    {
      "listKey": "inventory",
      "name": "The Green Blade",
      "spec": "d8",
      "detail": "Green bronze. Bites deeper into things that were once men.",
      "cost": "20gp",
      "category": "WEAPONS"
    }
  ],
  "retired": ["toybox/torch"]
}
```

`added` are gear this room adds to its system's lists — `listKey` is the system's. `retired` names ids in the **system's own catalogue** to take out of this room's pickers; an id the system has never had is reported and skipped. Both default to `[]`. Other files in `items/` are ignored with a warning.

### `hirelings/*.json` and `assets/*.json` — strict

```json
{ "name": "Brann", "sortOrder": 0, "sheet": { "trade": "Torchbearer" }, "portrait": "hirelings/brann.png" }
```

`assets/*.json` additionally takes `kind` (default `"starship"`), which the system must declare. `sheet` is free-form and system-shaped; `{}` is fine. `portrait` is a path into the same folder, and an image in these folders that no JSON names is reported as importing nothing.

### `obligations/*.json` — strict

```json
{ "name": "The Baron's loan", "owedTo": "The Baron", "amount": "500gp", "details": "Due at midwinter.", "sortOrder": 0 }
```

### `tables/*.json`

Random tables, in the shape The Devil's Tables writes them. Not strict, but the tables inside are validated hard.

```json
{
  "formatVersion": 1,
  "setName": "Rumours in the Vaults",
  "tables": [
    {
      "name": "Rumours",
      "dice": "d6",
      "columns": ["Roll", "Rumour"],
      "rows": [
        { "label": "1-3", "min": 1, "max": 3, "cells": ["The vaults move at night."] },
        { "label": "4-6", "min": 4, "max": 6, "cells": ["They do not, and that is worse."] }
      ]
    }
  ]
}
```

- `dice` matches `^\d*d(100|66|44|30|20|12|10|8|6|5|4)$` — `d6`, `2d6`, `d5`, `d66`, `d100`. `d44` and `d66` are read as digit pairs, so a d66 table covers 11–66 rather than 1–66.
- **A die that is not on that list is refused, and the whole set with it.** A source written for `d3`, `d7`, or `d16` imports fine once it is remapped onto a die that is: a three-row `d3` table becomes a `d6` whose rows are `1-2`, `3-4`, `5-6`, which rolls exactly the same odds. Never squeeze rows onto a die that does not divide evenly — a `d3` on a `d10` gives the first row a bigger share than the others, and the table stops meaning what its author wrote.
- Rows must cover ascending, non-overlapping ranges. `cells` has one entry per column after the roll column.
- **Do not write `tags`.** A tag the destination server has never heard of refuses the whole set. Leave them out and let the GM tag it.
- Imported sets land in the **server-wide** table catalogue, named for the campaign. Say so in `campaign.md` if you are shipping many.

## Sizes and limits

| Limit                        | Default                                      |
| ---------------------------- | -------------------------------------------- |
| One image                    | 60 MB                                        |
| One MP3                      | 50 MB                                        |
| Files in one campaign        | 5,000                                        |
| The whole campaign, expanded | 2 GB, and the server's own storage allowance |

Maps and music are the whole of a campaign's size; everything else is kilobytes. If a campaign will not fit, split it into two bundles that **share a `campaignId`** — the material in one, the art in the other. They land in the same room and are treated as one campaign.

## Before you hand it over

Run the checker. It catches what the importer would refuse, without needing a server:

```bash
node tools/check.mjs campaigns/<name> [--system ../devils-toys-<id>]
node tools/build.mjs campaigns/<name> [--system ../devils-toys-<id>]
```

The checker is a courtesy, not the authority — the application decides. But if the checker complains, the import will too.

## Writing well, not just validly

The format will accept a campaign that is technically fine and useless at the table. What makes one worth importing:

- **Names a GM can say out loud.** "The Under Halls", not "map-02".
- **`notes` that answer what a GM asks mid-sentence**: what this person wants, what they will lie about, what happens if the party attacks. Not a restatement of the statblock.
- **Zones that mean something.** "Gatehouse" and "Courtyard" tell a GM where people are; "Zone 1" and "Zone 2" do not.
- **Nothing that points at a page.** "See pg. 36" is the commonest thing left behind when a book becomes a campaign, and it means nothing in a room. Name the NPC, the map, or the table instead.
- **A `campaign.md` that says what to do first.** A GM opening a strange campaign wants one paragraph: what this is, and where to start.
- **Fewer, better encounters.** Three prepared fights that matter beat twenty that are a statblock and a room name.
