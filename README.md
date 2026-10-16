# The Devil's Toys — campaign importer kit

Everything needed to prepare a **campaign bundle** for [The Devil's Toys](https://github.com/tpskowski/the-devils-toys): the format written out for a language model to follow, prompts that put one to work, a checker that catches what the importer would refuse, and a builder that produces the zip a GM imports.

A campaign is a room's worth of prepared material in one file — maps, scenes, handouts, music, NPCs, encounters, gear, the party's hirelings, the calendar the world runs on. A GM imports it from **Room Config → Campaign** and it all lands at once.

## What is here

| | |
| --- | --- |
| [`AGENTS.md`](AGENTS.md) | The format, written for whoever is doing the writing — a model or you. Every schema, every refusal, and the three things nobody can guess without asking. |
| [`prompts/`](prompts) | Prompts that turn source material into a campaign: an adventure you have, notes you have written, or a folder of art. |
| [`campaigns/`](campaigns) | Two worked examples. One of everything, and the smallest useful thing. |
| [`tools/check.mjs`](tools/check.mjs) | Says what the importer would refuse, without needing a server. |
| [`tools/build.mjs`](tools/build.mjs) | Checks, then zips. |

Supports current bundle version 2 and legacy version 1. Wiki pages, room dice settings, and portable item keys travel with current room exports.

No dependencies. Node 22 or newer, and nothing else — clone it and run it.

## Using it

```bash
node tools/check.mjs campaigns/sample-vaults-under-vane
node tools/build.mjs campaigns/sample-vaults-under-vane
```

That writes `dist/sample-vaults-under-vane.devilcampaign.zip`. Hand it to a GM, who imports it from Room Config → Campaign, reads what it would do, and confirms.

## Using it with a model

1. Give the model [`AGENTS.md`](AGENTS.md) — all of it. It is the spec, and the importer refuses what it does not recognise rather than guessing.
2. Give it one of the [prompts](prompts), and your source material.
3. Have it write into `campaigns/<your-campaign>/`.
4. Run the checker until it is silent. **Give the model the checker's output** rather than fixing things yourself — the messages name the file and the rule, which is what it needs to correct itself.
5. Build, and hand over the zip.

The single most useful thing you can give a model beyond `AGENTS.md`: **an export of a room already running the system you are writing for.** Room Config → Campaign → Export this room. Its `npcs/`, `items/`, and `encounters/` are written in that system's own vocabulary, which is the one thing the format cannot tell anybody.

When the system's repository is available beside this one, make the checker use
the definition directly:

```bash
node tools/check.mjs campaigns/my-campaign --system ../devils-toys-monolith
node tools/build.mjs campaigns/my-campaign --system ../devils-toys-monolith
```

That additionally checks the manifest's system id, NPC statblock fields and
types, item list keys and retired ids, encounter sides and initiative model,
hireling support, and shared asset kinds. The application remains the authority,
but this catches system-shaped data that it would otherwise drop or skip.

## The shape of a campaign

```text
sample-vaults-under-vane/
├── manifest.json        what this is, and which game system it needs
├── campaign.md          prose, shown to the GM at import
├── room.json            a name, a theme, and which room features to switch on
├── calendar.json        the world's calendar
├── maps/                images, plus an optional index.json naming them
├── scenes/              images
├── references/          handouts: images and Markdown
├── audio/               .mp3
├── playlists/           one .json per playlist
├── npcs/                one .json per NPC
├── encounters/          one .json per prepared fight
├── items/               index.json — gear this room adds
├── hirelings/           one .json each, plus portraits
├── assets/              ships, strongholds — whatever the system has
├── obligations/         what the party owes
├── tables/              random tables
└── wiki/                notebook Markdown, nested folders, optional index.json
```

**A folder's name is what makes its contents what they are.** A zip holding nothing but `maps/*.png` is a complete, valid campaign. Everything else only adds detail.

## The examples

Both are prefixed `sample-` so they stand apart from whatever you write beside them, which git ignores.

**[`campaigns/sample-vaults-under-vane`](campaigns/sample-vaults-under-vane)** — one of everything: three maps, a scene, two handouts, music and a playlist, three NPCs, a hireling with a portrait, a debt, gear, a prepared fight with zones, a calendar with holidays, two random tables, and a private Wiki map legend. It names no game system, so it imports into any room.

**[`campaigns/sample-harbour-map-pack`](campaigns/sample-harbour-map-pack)** — three maps, a scene, and two index files. The smallest thing worth handing to somebody.

The art in both is placeholder: real PNGs of the right shape, flat colours, generated by [`tools/placeholder-art.mjs`](tools/placeholder-art.mjs). The MP3 is a second of silence. Replace them; nothing else changes when you do.

## What a campaign never carries

Players, accounts, characters, chat, dice history, or what is on screen. A campaign is prepared material, not a save file — and an imported encounter always arrives prepared rather than running.

## Revising one

Keep the `campaignId` the same and move the `version` on. A room remembers what an import left, so the next import brings across what you have corrected and leaves alone anything the GM has changed since. Change the `campaignId` and it lands as a second campaign beside the first.

## Licence

The tooling and the examples are CC0 — take them, change them, ship them. The Devil's Toys itself is separate; see its own repository.
