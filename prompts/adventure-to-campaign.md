# Prompt: turn an adventure into a campaign

Use this when you have a written adventure — a module, an SRD dungeon, something you have run before — and want it prepared as a campaign bundle.

Give the model access to `AGENTS.md` and `MANUAL.md`, then this, then the adventure.

---

You are preparing a campaign bundle for The Devil's Toys. `MANUAL.md` defines the format; follow it exactly, and remember that unknown JSON keys are refused rather than ignored.

I am giving you an adventure. Turn it into a campaign in `campaigns/<slug>/`.

**Read it first and tell me three things before you write anything:**

1. What the party is meant to do, in two sentences.
2. Which NPCs a GM will actually have to play — the ones with something to want. Not every name in the text.
3. Which scenes are worth preparing as encounters. Three that matter beat twenty that are a room and a statblock.

Then wait for me to answer this: **which game system is this for?** If I do not know, or say it does not matter, write it system-agnostic — `"system": "*"`, no statblock fields, no item `listKey`s, no encounter `sides`. That imports into any room, and a GM fills those in at the table.

## Then write, in this order

1. `manifest.json` — `bundleVersion: 2`, a stable `campaignId`, and `"version": "1.0"`.
2. `campaign.md` — what this is, what it assumes, **and where to start**. A GM opening a strange campaign wants one paragraph before anything else.
3. `npcs/*.json` — one per NPC worth playing. Put everything the schema has no field for into `notes`, as Markdown, and answer the three questions a GM asks mid-sentence: **what do they want, what will they lie about, what happens if the party attacks.** Not a restatement of a statblock.
4. `encounters/*.json` — the prepared fights. Name zones after places a GM can point at, not "Zone 1". Reference NPCs by their paths.
5. `items/index.json` — only gear the adventure actually introduces.
6. `tables/*.json` — rumours, wandering encounters, what is in the rubble. Omit `tags`.
7. `references/*.md` — handouts. Letters, notices, inscriptions. These are the things a GM reveals at the table, so write them as the thing itself rather than as a description of it.
8. `wiki/` — useful GM location notes and map legends. Pages default to private; use `wiki/index.json` to set titles, order, map bindings, and any explicitly shared pages.
9. `calendar.json`, `room.json`, `obligations/`, `hirelings/` — only if the adventure gives you something real for them.

## Art

Do not invent filenames for art that does not exist. Either:

- list what art is needed at the end of your reply, so I can supply it; or
- if I have given you a folder of images, put them in `maps/`, `scenes/`, or `references/` and write the `index.json` that names them properly.

An encounter may name a map only if that file is in the bundle.

## Finally

Run `node tools/check.mjs campaigns/<slug>` and fix what it reports, until it is silent. Then tell me what you left out of the adventure and why — that is usually the most useful thing you will say.
