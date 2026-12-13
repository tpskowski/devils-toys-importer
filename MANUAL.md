# Campaign bundle manual

A campaign bundle brings prepared maps, handouts, NPCs, pregenerated player characters, encounters, and other material into a room in The Devil's Toys. Room exports omit player characters, accounts, chat, and play history.

## Build and import your first bundle

1. Download or clone this repository and open a terminal in its root. The tools run directly with Node.js 22.5 or newer.
2. Create `campaigns/my-campaign/maps/` and put a map image in it. That alone makes a complete campaign. For worked examples, open the [small map pack](campaigns/sample-harbour-map-pack), [full adventure](campaigns/sample-vaults-under-vane) or [DCC characters](campaigns/sample-dcc-inventory).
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
  "bundleVersion": 2,
  "campaignId": "sample-vaults-under-vane",
  "name": "The Vaults Under Vane",
  "version": "1.0",
  "system": "*",
  "exportedAt": "2026-08-18T00:00:00.000Z",
  "licenses": ["CC BY-SA 4.0"]
}
```

- `app` is exactly this value. Write `bundleVersion: 2` for current bundles, including Wiki content. Version 1 bundles remain readable; versions above 2 are refused.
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
  "dice3dEnabled": false,
  "dice3dTheme": "room"
}
```

`theme` must be one of `heroic`, `digital`, `used`, `grim`, `shinji`, `production-type`. Anything else is dropped with a warning rather than refused.

`wikiEnabled` enables the room notebook. `dice3dEnabled` enables 3D dice. `dice3dTheme` is `room` (follow the room theme) or one of the theme ids above; unknown values are ignored with a warning. All feature switches are JSON booleans, not strings.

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

Each file creates an unassigned PC in the destination room. Players can claim it from the character pool. The checker rejects the reserved path `characters/index.json` because the importer skips it. A Toybox PC in `characters/vale.json` can start with the following fields.

```json
{ "name": "Vale", "sheet": {} }
```

Supply a name of 1–80 characters. The optional `sheet` object uses the destination system’s character sheet keys and values, including list keys for equipment. Omitted fields receive the same defaults as a manually created PC. Use the matching system ID when supplying system-specific values. The room sets ownership and rule context.

With `--system`, the checker validates values for declared sheet fields. Extra builder fields are preserved. The app checks the destination room’s effective sheet when importing a new PC.

Keep each PC’s bundle path stable. Re-importing the same campaign preserves an existing PC at that path, including a claimed or edited sheet. Different paths can create PCs with the same name.

#### DCC inventory

Use `"system": "dcc"` in the manifest. Both commands check `sheet.dccInventory` for DCC even without a system checkout. Pass the actual DCC repository to check declared fields too. Use a current TDT server with campaign inventory initialization and an inventory-enabled DCC package (tested with 0.5.2–0.5.4).

```sh
node tools/check.mjs campaigns/sample-dcc-inventory --system <dcc-repository>
node tools/build.mjs campaigns/sample-dcc-inventory --system <dcc-repository>
```

See [Bracken](campaigns/sample-dcc-inventory/characters/bracken.json) for a warrior with custom attacks, barding, a shield and a stack of bells. [Quill](campaigns/sample-dcc-inventory/characters/quill.json) shows a thief with text possessions and occupation weapons.

**Structured rows.** Put one object per item or stack in `sheet.dccInventory`. Each needs a unique string `id` (1–100 characters within that PC), a nonblank single-line `name` (up to 300 characters), a positive safe integer `quantity`, string `notes` (use `""` for none) and a `kind`. Optional `source` holds a catalogue ID such as `"dcc/shield"`. Supply all the properties below even when using a catalogue ID.

| Kind | Additional required properties |
| --- | --- |
| `item` | None. Use this for ordinary or custom equipment. |
| `legacy` | None. Set `name` to `weapons`, `armor` or `equipment` so the sheet displays the original description in `notes`. |
| `weapon` | `damage`, `backstab` (empty string if none), integer `attack` and `extraDamage`, `training` (`auto`, `trained`, `untrained`), `mode` (`melee`, `missile`), boolean `twoHanded` and `closeStrength`. |
| `armor` | Integer `ac`, `speed` and `penalty`, a die string `fumble`, boolean `shield` and `equipped`. Use negative numbers for reductions. |

Weapon and armor modifiers range from −100 to 100. Damage and backstab accept a string of one to three digits or a die expression such as `"d7"`, `"1d8+2"` or `"2d6"`. Use 1–20 dice, optionally followed by a signed one- or two-digit modifier. Supported sides are 3, 4, 5, 6, 7, 8, 10, 12, 14, 16, 20, 24, 30, 44, 66 and 100. Fumble requires a die expression.

With DCC 0.5.4 and a TDT build supporting `twoWeaponFighting`, a weapon can also have a boolean `lightweight` override for off-hand use. Omit it to use the system’s classification.

**Armor totals.** Equip at most one body armor row and one shield. The shield contributes to AC, speed and check penalties. Body armor sets the fumble die when both are worn. Carrying a two-handed weapon is allowed, but the character must remove the shield to attack with it or fight with two weapons.

For a new sheet, omit `armorClass`, `speed`, `fumbleDie` and `dccArmorPenalty` when TDT should derive them from worn gear. TDT adds armor to unadjusted base AC and speed and treats other supplied values as final totals. For manual adjustments, supply the **final** AC and speed including gear. Keep matching `dccArmorPenalty` and `fumbleDie` on an exported sheet, especially if an adjusted total happens to equal its unarmored base. Bracken imports at AC 17, 25 ft, 1d16 and −7. Removing both pieces restores AC 10, 30 ft, 1d4 and 0. The builder leaves those calculations to TDT.

The checker includes generated labels, the legacy backup and armor fields in the 250,000-character sheet limit. It reserves space for AC and speed when TDT still needs to calculate them. This can flag a sheet close to the limit even if the final totals would fit.

**Legacy sheets.** Omit `dccInventory` to keep using newline-separated text in `weapons`, `armor` and `equipment`. An empty array means an empty inventory. Use a number for `hpCurrent`. TDT converts old possessions when inventory changes, keeps the originals in `dccLegacyPossessions`, and keeps unclear descriptions as legacy notes. When a backup already exists, the builder matches each structured label to one text line and saves unmatched lines in an editable legacy note in the ZIP. For example, two `Rope` lines and one structured `Rope` leave one `Rope` line in the note. Source files stay unchanged.

Keep occupation aliases intact, including the underlying weapon and damage, as in `Quill (as dart, 1d4)`. TDT uses the dart's missile and close-range properties. For structured aliases use `name: "Quill (as dart)"`, `source: "dcc/dart"`, `mode: "missile"` and `closeStrength: true` alongside the other required properties.

These legacy weapon lines include the character's melee bonus.

```text
Antlers • deed die +1 attack • 1d8 + deed die damage
Hooves • deed die +1 attack • 1d6 + deed die damage
```

For a warrior with `meleeAttack: 1` and `deedDie: "d4"`, use trained melee rows with damage `"1d8"` and `"1d6"`, and zero `attack` and `extraDamage`. TDT adds the character bonuses and deed roll. Keep thief skills such as `sneakSilently` on the sheet. TDT applies the worn penalty to affected checks.

Run `npm test` for local checks. With a built TDT checkout and its dependencies installed, run `node tools/test-dcc-import.mjs <tdt-repository> <dcc-repository>` to build a temporary copy of the example, import it, claim and edit PCs, roll attacks and a thief check, change armor and re-import. The test uses TDT's temporary server and database and removes them at the end.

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
- Add PCs to the encounter in the room after import. Bundle combatants reference NPCs and hirelings.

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
