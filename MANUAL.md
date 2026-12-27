# Campaign bundle manual

A campaign bundle brings prepared maps, handouts, NPCs, pregenerated player characters, encounters, and other material into a room in The Devil's Toys. Room exports omit player characters, accounts, chat, and play history.

## Build and import your first bundle

1. Download or clone this repository and open a terminal in its root. The tools run directly with Node.js 22.5 or newer.
2. Create `campaigns/my-campaign/maps/` and put a map image in it. That alone makes a complete campaign. For worked examples, open the [small map pack](campaigns/sample-harbour-map-pack) or the [full adventure](campaigns/sample-vaults-under-vane).
3. Run the two commands below. Fix any errors the checker names and review its notes before building.

```sh
node tools/check.mjs campaigns/my-campaign
node tools/build.mjs campaigns/my-campaign
```

The builder prints the ZIP path. By default it writes to `dist/`, using the manifest's `campaignId` or, if omitted, the folder name. For this example the file is `dist/my-campaign.devilcampaign.zip`.

4. To test locally, open a test room as GM in your running [The Devil's Toys instance](https://github.com/tpskowski/the-devils-toys). Go to **Room Config → Campaign → Import a campaign** and select the ZIP. Check the preview for skipped content and review how existing entries will be handled. Choose **Import into this room**, then open the map in the Library. For a larger bundle, also open a prepared encounter or wiki page and check its references.
5. For local play, import the finished ZIP into the intended room using the same steps. For remote play, send the ZIP to the GM to import on their server. When revising a campaign, keep its `campaignId`, increment its version, and review the handling of existing entries in the import preview.

## Bundle format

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
├── characters/          one .json per pregenerated player character
├── npcs/                one .json per NPC
├── encounters/          one .json per prepared fight
├── items/               index.json only
├── hirelings/           one .json each, plus their portraits
├── assets/              one .json each, plus their portraits
├── obligations/         one .json per debt
├── tables/              one .json per random-table set
└── wiki/                .md pages, optional index.json; up to four folder levels
```

Nothing else. **Only `wiki/` may have nested folders**, up to four folder levels beneath it. `maps/level-1/keep.png` is still refused. No other files beside the four at the root.

That includes your own working files. The document you are adapting, a listing of the art you pulled out of it, notes to yourself — none of them have a folder, and each one is a refusal that names it. Keep them outside the campaign directory, or put the ones a GM would actually want into `references/` as Markdown. Everything inside the directory is either part of the bundle or a reason it will not import.

## Unknown fields are refused

Every JSON file below except `manifest.json`, `calendar.json`, and `tables/*.json` is read **strictly**: a key that is not in its schema fails the import and names the file. Do not add `description`, `notes`, `id`, `tags`, or anything else you think would be helpful. If a piece of information has nowhere to go in these schemas, put it in `campaign.md` or in a field that is already prose (`notes`, `detail`).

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
  "bundleVersion": 3,
  "campaignId": "sample-vaults-under-vane",
  "name": "The Vaults Under Vane",
  "version": "1.0",
  "system": "*",
  "exportedAt": "2026-08-18T00:00:00.000Z",
  "licenses": ["CC BY-SA 4.0"]
}
```

- `app` is exactly this value. Versions 1 through 4 are readable. Use version 3 for room configuration or shared group values and version 4 whenever a group key begins with `$director.`. Older versions cannot safely represent those private values.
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
  "mapNotationEnabled": false,
  "wikiEnabled": true,
  "characterWizardOnEntry": true,
  "dice3dEnabled": false,
  "dice3dTheme": "room"
}
```

`theme` accepts `used`, `grim`, `shinji`, `production-type`, `roanapur-1995`, `chinese-cigarettes`, `classic-dungeons`, `christmas-town` and `paper`. The server translates the legacy themes `heroic` and `digital`. Custom themes require a matching installation.

`wikiEnabled` enables the room notebook. In systems with a character wizard, `characterWizardOnEntry` controls whether players without an active character are invited to start it on entry. Omit the option to leave the room setting alone. `dice3dEnabled` enables 3D dice. `dice3dTheme` is `room` (follow the room theme) or one of the theme ids above; unknown values are ignored with a warning. All feature switches are JSON booleans, not strings.

These are applied only if the GM ticks the box, or automatically when a room is **made** from the bundle.

The optional `groupState` and `systemConfiguration` fields require a named system in the manifest. For `groupState`, use a JSON object of at most 250,000 serialized JavaScript characters. `systemConfiguration` has a nonempty `base`, an array of `modules`, a `resolutions` object and optional `modes`. Copy the configuration from a compatible room export. The destination validates the selected modules and sheets.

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

`month` is a zero-based index into `monthNames`; `day` starts at 1. `segment` counts from zero within `segmentsPerDay` (1–100), which defaults to the number of segment names, or 1 if none are named. Segment names may be empty. The app wraps the current month and segment and clamps the current day to the calendar.

An event's `cadence` is `once`, `holiday`, `weekly`, `biweekly`, `monthly`, or `interval`. A weekly event's `day` is a weekday (1-based); otherwise it is a day of the month. Holidays use `month`; one-time events use `startYear` and `month`. Biweekly and interval events count in both directions from the date `startYear/month/day`; biweekly means two of this calendar's weeks, while interval uses `intervalDays`. Omitted year/month anchors default to year 1/month 0. Legacy biweekly events without `startYear` are anchored to year 1/month 0.

Events may also carry `intervalDays` (1–400, defaults to daysPerWeek), `durationDays` (1–400, defaults to 1), and `hidden` (boolean, defaults to false). For example:

```json
{ "id": "patrol", "name": "The patrol returns", "cadence": "interval", "day": 4, "month": 0, "startYear": 812, "intervalDays": 3, "durationDays": 1, "hidden": true }
```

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

**A file must be what its extension says.** The importer reads the first bytes: a `.png` that is a JPEG is refused. Markdown must be UTF-8 with no NUL bytes. Handouts belong in `references/`; notebook pages belong in `wiki/`.

### `playlists/*.json` — strict

```json
{ "name": "Combat", "sortOrder": 0, "tracks": ["audio/dirge.mp3", "audio/the-march.mp3"] }
```

Every track is a path into `audio/`, and one that is not there is refused rather than dropped.

### `characters/*.json`

Each file creates an unassigned PC in the destination room. Players can claim it from the character pool. For example, a Toybox PC in `characters/vale.json` can start with:

```json
{ "name": "Vale", "sheet": {} }
```

Supply a name of 1–80 characters. The optional `sheet` object may contain at most 250,000 serialized JavaScript characters. It uses the destination system’s character sheet keys and values, including list keys for equipment. Omitted fields receive the same defaults as a manually created PC. Use the matching system ID when supplying system-specific values. The room sets ownership and rule context.

With `--system`, the checker validates values for declared sheet fields. For DCC, use a number for `hpCurrent` and text for `equipment` (separate items with newlines). Extra builder fields are preserved. The app checks the destination room’s effective sheet when importing a new PC.

Keep each PC’s bundle path stable. Re-importing the same campaign preserves an existing PC at that path, including a claimed or edited sheet. Different paths can create PCs with the same name.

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
- **Only NPCs and hirelings can enter a prepared fight.** NPC combatants may carry string-valued `statblockText` and `statblockOverrides` with string, number or null values. A null override removes an inherited field.
- Add player characters to a fight in the room after import.

An imported encounter is always prepared, never running.

### `items/index.json` — strict

```json
{
  "added": [
    {
      "key": "green-blade",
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

`key` is optional, unique within `added`, and matches `^[a-z0-9][a-z0-9-]{0,80}$`. Keep it stable: Wiki mentions address the item as `items/index.json#green-blade`. Current room exports include these keys.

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

### `wiki/` — notebook pages and map legends

Write UTF-8 `.md` pages, with at most four nested folder levels beneath `wiki/` and at most 256 KiB per page. Folder and file names must be portable: no empty components, `.` or `..`, control characters, `\\ / : * ? " < > |` within a component, trailing dots/spaces, or Windows reserved names such as `CON.md`. Only the top-level `wiki/index.json` may be JSON.

Pages need no index: their first Markdown heading supplies the title, falling back to their filename; they default to private with sort order 0. An optional **strict** index adds detail:

```json
{
  "files": [
    { "file": "places/the-keep.md", "title": "The Keep — GM notes", "sortOrder": 0, "visible": false, "map": "maps/the-keep.png" }
  ],
  "folders": [
    { "path": "places", "sortOrder": 0 }
  ]
}
```

Both arrays are optional. File and folder paths here are relative to `wiki/`. Entries cannot repeat a file or folder; listed files must exist. Folder entries can preserve empty folders. `sortOrder` is an integer from -1,000,000 to 1,000,000. `title` is optional, non-empty, and at most 160 characters. `map` binds a page as a legend to a file in `maps/` only (not `scenes/`); a map may have only one legend. Sharing a map does not share its private legend. Imported pages and folders belong to the importing GM.

Portable mentions inside Wiki Markdown use bundle paths, including extensions:

```markdown
:npc[Lady Vane]{path=npcs/lady-vane.json}
:follower[Brann]{path=hirelings/brann.json}
:asset[The Keep]{path=maps/the-keep.png}
:page[The Keep notes]{path=wiki/places/the-keep.md}
:item[The Green Blade]{path=items/index.json#green-blade}
```

The `asset` mention names Library media, not a group asset in `assets/`. A system catalogue item may retain its system id, for example `:item[Torch]{id=toybox/torch}`, only when the destination system actually declares it. Wiki mentions of PCs export as plain labels. Unresolvable portable mentions become plain labels with an import report; unlike an encounter's missing map, they do not refuse the bundle. The checker validates Wiki paths, indexes, and map bindings; the app parses and resolves inline mentions against what actually imports.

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
      "columns": ["Rumour"],
      "rows": [
        { "label": "1-3", "min": 1, "max": 3, "cells": ["The vaults move at night."] },
        { "label": "4-6", "min": 4, "max": 6, "cells": ["They do not, and that is worse."] }
      ]
    }
  ]
}
```

- Supported dice: `d3`, `d4`, `d5`, `d6`, `d7`, `d8`, `d10`, `d12`, `d14`, `d16`, `d20`, `d24`, `d30`, `d44`, `d66`, and `d100`, with optional counts such as `2d6`. Case and whitespace are normalized by the app. `d44` and `d66` are digit pairs: a d66 table uses digits 1–6 in each position, from 11 to 66.
- Unsupported dice are refused. Remap only when a supported die divides evenly among the source outcomes; never change their odds. `d3`, `d7`, and `d16` no longer need remapping.
- Rows must have ascending, non-overlapping ranges, with `label` matching `min` and `max`. Open-ended labels such as `2-` and `20+` use -1000 and 1000 as their respective bounds.
- `columns` contains **content headings only**. The app supplies the roll column. Each row's `cells` should have exactly one entry per content column; mismatches are padded or truncated by the app and warned about by the checker.
- **Do not write `tags`.** A tag the destination server has never heard of refuses the whole set. Leave them out and let the GM tag it.
- Imported sets land in the **server-wide** table catalogue, named for the campaign. Say so in `campaign.md` if you are shipping many.

## Sizes and limits

| Limit                        | Default                                      |
| ---------------------------- | -------------------------------------------- |
| One image                    | 60 MB                                        |
| One Wiki page                | 256 KiB                                      |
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

The checker is a courtesy, not the authority — the application decides. Errors stop a build; notes flag normalization, potential content loss, and destination-dependent behavior. With `--system`, errors also include content that the destination would drop or skip.

## Writing well, not just validly

The format will accept a campaign that is technically fine and useless at the table. What makes one worth importing:

- **Names a GM can say out loud.** "The Under Halls", not "map-02".
- **`notes` that answer what a GM asks mid-sentence**: what this person wants, what they will lie about, what happens if the party attacks. Not a restatement of the statblock.
- **Zones that mean something.** "Gatehouse" and "Courtyard" tell a GM where people are; "Zone 1" and "Zone 2" do not.
- **Nothing that points at a page.** "See pg. 36" is the commonest thing left behind when a book becomes a campaign, and it means nothing in a room. Name the NPC, the map, or the table instead.
- **A `campaign.md` that says what to do first.** A GM opening a strange campaign wants one paragraph: what this is, and where to start.
- **Fewer, better encounters.** Three prepared fights that matter beat twenty that are a statblock and a room name.

## Licence

The tooling and worked examples are CC0.

## Standalone tools

Pair this kit's `experimental/rust-port` branch with the matching [tabletop branch](https://github.com/tpskowski/the-devils-toys/tree/experimental/rust-port). Check that `devils-toys campaign --help` lists both commands before using it. The experimental CLI accepts versions 1 through 4 and manifest-free packs. Use a host that understands version 4 for Director-only data. Keep the original version when transporting existing campaigns.

```sh
devils-toys campaign check campaigns/my-campaign --system ../my-system
devils-toys campaign build campaigns/my-campaign --system ../my-system --out dist
```

Both commands work offline. Omit `--system` if you have no local system folder. When supplied, the folder provides `devilsystem.json`, `system.json` and `items.json`. The checker can flag unsupported NPC fields, list keys, retired IDs, sides, hirelings and group assets. It cannot know which books a GM has enabled, which tags exist or how much upload space remains. Review the import preview before applying.

- Check exits with 0 on success, 1 for content errors and 2 for usage errors. Add `--json` to `campaign check` for arrays named `problems` and `notes`.
- Build checks the source before writing. Choose a separate output folder. Each builder uses stable timestamps and ordering. Compression and ZIP metadata may differ between the two builders. Compare extracted file names and contents for interchange.
- The standalone checker reserves Windows device names, rejects symlinks and limits combined JSON, campaign overview and Wiki text to 64 MiB. Maps, audio and reference Markdown use the separate file and bundle allowances. Split oversized campaigns into parts sharing the same ID.
- The two Node commands still run directly without installing packages. Set `DEVILS_TOYS_CAMPAIGN_BIN` to an absolute path to a trusted executable to route them through Rust. Unset it to return to Node. The optional illustration script still needs Node.

To check the same fixtures through both engines from a POSIX shell, run the following in the kit directory.

```sh
npm test
DEVILS_TOYS_CAMPAIGN_BIN=/absolute/path/to/devils-toys npm test
```
