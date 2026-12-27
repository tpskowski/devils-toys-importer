import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { check } from "./check.mjs";
import { filesUnder, zip } from "./zip.mjs";
import { spawnSync } from "node:child_process";

const png = Buffer.from("89504e470d0a1a0a00000000", "hex");
function writeFile(root, relative, contents) {
  const target = path.join(root, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, contents);
}

function campaignFixture(context) {
  const held = fixture();
  context.after(() => fs.rmSync(held.root, { recursive: true, force: true }));
  return held;
}

const calendar = {
  year: 812,
  month: 0,
  day: 1,
  segment: 0,
  daysPerWeek: 7,
  daysPerMonth: 30,
  dayNames: ["Day"],
  monthNames: ["Month"],
  segmentNames: [],
  events: []
};
const table = {
  name: "Rumours",
  dice: "d6",
  columns: ["Rumour"],
  rows: [{ label: "1-6", min: 1, max: 6, cells: ["A rumour"] }]
};

const writeJson = (root, relative, value) => {
  const target = path.join(root, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, `${JSON.stringify(value, null, 2)}\n`);
};

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "campaign-check-"));
  const campaign = path.join(root, "campaign");
  const system = path.join(root, "system");
  fs.mkdirSync(campaign);
  fs.mkdirSync(system);

  writeJson(system, "devilsystem.json", {
    app: "devils-toys-system",
    systemId: "monolith"
  });
  writeJson(system, "system.json", {
    id: "monolith",
    name: "Monolith",
    npcStatblock: {
      fields: [
        { key: "hp", label: "HP", kind: "number" },
        { key: "attacks", label: "Weapon 1", kind: "text" }
      ]
    },
    characterSheet: { lists: [{ key: "equipment" }, { key: "augmentations" }] },
    initiative: { sides: [{ id: "party" }, { id: "enemies" }] },
    groupPage: { hirelings: {}, starshipSheet: {} }
  });
  writeJson(system, "items.json", {
    lists: { equipment: [{ id: "monolith/laser-rifle", name: "Laser Rifle" }] }
  });
  writeJson(campaign, "manifest.json", {
    app: "devils-toys-campaign",
    bundleVersion: 1,
    campaignId: "karth",
    name: "Karth",
    system: "monolith"
  });
  return { root, campaign, system };
}

test("checks pregenerated PC sheets and rejects ownership fields", (context) => {
  const { campaign } = campaignFixture(context);
  const file = "characters/vale.json";
  writeJson(campaign, file, { name: "Vale", sheet: { equipment: ["Rope"] } });
  assert.deepEqual(check(campaign).problems, []);
  for (const invalid of [{ name: " " }, { name: "Vale", sheet: [] }, { name: "Vale", owner: 1 }]) {
    writeJson(campaign, file, invalid);
    assert.ok(check(campaign).problems.some((problem) => problem.includes(file)));
  }
});

test("validates declared PC fields with the selected system and retains builder data", (context) => {
  const { campaign, system } = campaignFixture(context);
  const definition = JSON.parse(fs.readFileSync(path.join(system, "system.json"), "utf8"));
  definition.characterSheet.sections = [{ fields: [
    { key: "hpCurrent", kind: "number" }, { key: "notes", kind: "textarea" },
    { key: "trained", kind: "checkbox" }, { key: "talents", kind: "entries" },
    { key: "side", kind: "text", options: [{ value: "north" }] }
  ] }];
  writeJson(system, "system.json", definition);
  const file = "characters/vale.json";
  function problems(sheet) {
    writeJson(campaign, file, { name: "Vale", sheet });
    return check(campaign, { systemRoot: system }).problems;
  }
  assert.deepEqual(problems({ hpCurrent: 3, notes: "Rope", trained: false, talents: ["Lore"],
    side: "north", equipment: [null, "Knife"], builderState: { level: 1 } }), []);
  assert.ok(problems({ talents: [{ title: "Lore", creationGrant: 3 }] }).some(line => line.includes("sheet.talents")));
  for (const [key, value] of Object.entries({ hpCurrent: {}, notes: [], trained: 1,
    talents: [{}], side: "missing", equipment: "Knife" })) {
    assert.ok(problems({ [key]: value }).some((line) => line.includes(file) && line.includes(`sheet.${key}`)));
  }
});

test("checks campaign vocabulary against a system repository", (context) => {
  const held = fixture();
  context.after(() => fs.rmSync(held.root, { recursive: true, force: true }));

  writeJson(held.campaign, "npcs/bleached-one.json", {
    name: "Bleached One",
    statblock: { hp: 12, attacks: "Harpoon (D8)" }
  });
  writeJson(held.campaign, "items/index.json", {
    added: [{ listKey: "equipment", name: "Coral Dust" }],
    retired: ["monolith/laser-rifle"]
  });
  writeJson(held.campaign, "encounters/mine.json", {
    name: "The Mine",
    sides: [{ side: "enemies" }],
    combatants: [{ npc: "npcs/bleached-one.json", side: "enemies" }]
  });
  writeJson(held.campaign, "assets/catherizer.json", { name: "The Catherizer", kind: "starship" });
  writeJson(held.campaign, "hirelings/guide.json", { name: "Guide" });

  assert.deepEqual(check(held.campaign, { systemRoot: held.system }).problems, []);
});

test("names system-shaped data that would be dropped or skipped", (context) => {
  const held = fixture();
  context.after(() => fs.rmSync(held.root, { recursive: true, force: true }));

  writeJson(held.campaign, "npcs/bleached-one.json", {
    name: "Bleached One",
    statblock: { hp: "twelve", instinct: 60 }
  });
  writeJson(held.campaign, "items/index.json", {
    added: [{ listKey: "inventory", name: "Coral Dust" }],
    retired: ["monolith/not-real"]
  });
  writeJson(held.campaign, "encounters/mine.json", {
    name: "The Mine",
    individualInitiative: true,
    sides: [{ side: "neutral" }],
    combatants: [{ npc: "npcs/bleached-one.json", side: "neutral" }]
  });
  writeJson(held.campaign, "assets/ranch.json", { name: "The Ranch", kind: "stronghold" });

  const { problems } = check(held.campaign, { systemRoot: held.system });
  assert.match(problems.join("\n"), /HP must be a number/);
  assert.match(problems.join("\n"), /unknown Monolith statblock field "instinct"/);
  assert.match(problems.join("\n"), /not a Monolith character list/);
  assert.match(problems.join("\n"), /not in Monolith's item catalogue/);
  assert.match(problems.join("\n"), /does not allow individual initiative/);
  assert.match(problems.join("\n"), /side "neutral"/);
  assert.match(problems.join("\n"), /no shared asset kind "stronghold"/);
});

test("refuses a campaign manifest naming another system", (context) => {
  const held = fixture();
  context.after(() => fs.rmSync(held.root, { recursive: true, force: true }));
  const manifest = JSON.parse(fs.readFileSync(path.join(held.campaign, "manifest.json"), "utf8"));
  manifest.system = "cairn";
  writeJson(held.campaign, "manifest.json", manifest);

  assert.match(check(held.campaign, { systemRoot: held.system }).problems.join("\n"), /points at Monolith/);
});

test("accepts current exports including nested Wiki pages and portable mentions", (context) => {
  const { campaign } = campaignFixture(context);
  const manifest = JSON.parse(fs.readFileSync(path.join(campaign, "manifest.json")));
  writeJson(campaign, "manifest.json", { ...manifest, bundleVersion: 2 });
  writeJson(campaign, "room.json", { wikiEnabled: true, dice3dEnabled: true, dice3dTheme: "room" });
  writeJson(campaign, "items/index.json", { added: [{ key: "blade", listKey: "equipment", name: "Blade" }] });
  writeJson(campaign, "npcs/vane.json", { name: "Vane" });
  writeFile(campaign, "maps/keep.png", png);
  writeFile(
    campaign,
    "wiki/places/keep.md",
    "# Keep\n:npc[Vane]{path=npcs/vane.json}\n:item[Blade]{path=items/index.json#blade}"
  );
  writeJson(campaign, "wiki/index.json", {
    files: [{ file: "places/keep.md", title: "The Keep", map: "maps/keep.png", visible: false, sortOrder: -1 }],
    folders: [{ path: "places", sortOrder: 0 }, { path: "empty" }]
  });
  const result = check(campaign);
  assert.deepEqual(result.problems, []);
  assert.deepEqual(result.notes, []);
  assert.ok(filesUnder(campaign).has("wiki/places/keep.md"));
  assert.ok(zip(filesUnder(campaign)).includes(Buffer.from("wiki/places/keep.md")));
});

test("accepts all current dice and legacy and modern calendar events", (context) => {
  const { campaign } = campaignFixture(context);
  writeJson(campaign, "calendar.json", {
    ...calendar,
    segmentsPerDay: 6,
    events: ["once", "holiday", "weekly", "biweekly", "monthly", "interval"].map((cadence) => ({
      id: cadence,
      name: cadence,
      cadence,
      day: 1,
      ...(cadence === "interval" ? { startYear: 812, month: 1, intervalDays: 3, durationDays: 2, hidden: true } : {})
    }))
  });
  writeJson(campaign, "tables/dice.json", {
    formatVersion: 1,
    tables: [3, 4, 5, 6, 7, 8, 10, 12, 14, 16, 20, 24, 30, 44, 66, 100].map((die) => ({
      ...table,
      name: `d${die}`,
      dice: ` D ${die} `,
      rows: [{ label: `1-${die}`, min: 1, max: die, cells: ["Result"] }]
    }))
  });
  assert.deepEqual(check(campaign).problems, []);
});

const rejectedCases = [
  [
    "future bundle",
    "manifest.json",
    { app: "devils-toys-campaign", campaignId: "test", name: "Test", system: "*", bundleVersion: 5 },
    /bundleVersion/
  ],
  ["wizard boolean", "room.json", { characterWizardOnEntry: "true" }, /characterWizardOnEntry/],
  ["room boolean", "room.json", { dice3dEnabled: "true" }, /dice3dEnabled/],
  ["blank NPC name", "npcs/vane.json", { name: " " }, /name/],
  ["NPC stat value", "npcs/vane.json", { name: "Vane", statblock: { hp: true } }, /statblock/],
  ["unknown key", "npcs/vane.json", { name: "Vane", portrait: "vane.png" }, /portrait/],
  ["long notes", "npcs/vane.json", { name: "Vane", notes: "x".repeat(10001) }, /notes/],
  ["negative order", "playlists/music.json", { name: "Music", sortOrder: -1 }, /sortOrder/],
  [
    "duplicate item key",
    "items/index.json",
    { added: [1, 2].map(() => ({ key: "blade", name: "Blade", listKey: "equipment" })) },
    /same item key/
  ],
  ["invalid item key", "items/index.json", { added: [{ key: "Bad Key", name: "Blade", listKey: "equipment" }] }, /key/],
  [
    "event interval",
    "calendar.json",
    { ...calendar, events: [{ id: "x", name: "X", cadence: "interval", day: 1, intervalDays: 0 }] },
    /intervalDays/
  ],
  [
    "event visibility",
    "calendar.json",
    { ...calendar, events: [{ id: "x", name: "X", cadence: "once", day: 1, hidden: "false" }] },
    /hidden/
  ],
  [
    "table range",
    "tables/test.json",
    { formatVersion: 1, tables: [{ ...table, rows: [{ label: "1-6", min: 1, max: 5, cells: ["Bad"] }] }] },
    /invalid range/
  ],
  [
    "table cells",
    "tables/test.json",
    { formatVersion: 1, tables: [{ ...table, rows: [{ label: "1-6", min: 1, max: 6, cells: null }] }] },
    /array of cells/
  ],
  [
    "table overlap",
    "tables/test.json",
    { formatVersion: 1, tables: [{ ...table, rows: [table.rows[0], table.rows[0]] }] },
    /overlap/
  ],
  ["unsupported die", "tables/test.json", { formatVersion: 1, tables: [{ ...table, dice: "d9" }] }, /die/],
  ["Wiki traversal", "wiki/index.json", { folders: [{ path: "../outside" }] }, /unsafe/],
  ["Wiki reserved name", "wiki/index.json", { folders: [{ path: "CON" }] }, /unsafe/],
  ["Wiki missing page", "wiki/index.json", { files: [{ file: "absent.md" }] }, /does not hold/],
  ["Wiki unknown key", "wiki/index.json", { files: [{ file: "keep.md", name: "Keep" }] }, /name/],
  ["Wiki folder depth", "wiki/index.json", { folders: [{ path: "a/b/c/d/e" }] }, /over-deep/]
];
for (const [name, file, value, expected] of rejectedCases)
  test(`rejects ${name}`, (context) => {
    const { campaign } = campaignFixture(context);
    writeJson(campaign, file, value);
    assert.match(check(campaign).problems.join("\n"), expected);
  });

test("reports malformed containers without throwing", (context) => {
  const { campaign } = campaignFixture(context);
  for (const [file, value] of [
    ["room.json", null],
    ["npcs/vane.json", []],
    ["calendar.json", { ...calendar, events: {} }],
    ["maps/index.json", { files: {} }],
    ["playlists/music.json", { name: "Music", tracks: {} }],
    ["encounters/gate.json", { name: "Gate", combatants: [null] }],
    ["items/index.json", { added: "wrong" }],
    ["wiki/index.json", { files: [null] }],
    ["tables/test.json", { formatVersion: 1, tables: {} }]
  ])
    writeJson(campaign, file, value);
  assert.ok(check(campaign).problems.length >= 9);
});

test("requires references to resolve within the correct folder", (context) => {
  const { campaign } = campaignFixture(context);
  writeFile(campaign, "references/letter.md", "A letter");
  writeJson(campaign, "encounters/gate.json", { name: "Gate", map: "references/letter.md" });
  writeJson(campaign, "playlists/music.json", { name: "Music", tracks: ["references/letter.md"] });
  writeJson(campaign, "hirelings/guide.json", { name: "Guide", portrait: "references/letter.md" });
  const problems = check(campaign).problems.join("\n");
  for (const file of ["encounters/gate.json", "playlists/music.json", "hirelings/guide.json"])
    assert.ok(problems.includes(file));
});

test("checks Wiki bindings, duplicates, actual nesting, size and encoding", (context) => {
  const { campaign } = campaignFixture(context);
  writeFile(campaign, "maps/keep.png", png);
  writeFile(campaign, "scenes/gate.png", png);
  writeFile(campaign, "wiki/keep.md", "# Keep");
  writeJson(campaign, "wiki/index.json", {
    files: [
      { file: "keep.md", map: "maps/keep.png" },
      { file: "keep.md", map: "maps/keep.png" },
      { file: "keep.md", map: "scenes/gate.png" }
    ],
    folders: [{ path: "places" }, { path: "places" }]
  });
  let problems = check(campaign).problems.join("\n");
  for (const message of [/same file/, /same folder/, /same map binding/, /not a map/]) assert.match(problems, message);
  writeJson(campaign, "wiki/index.json", {});
  writeFile(campaign, "wiki/keep.md", "x".repeat(256 * 1024 + 1));
  writeFile(campaign, "wiki/invalid.md", Buffer.from([0xc3, 0x28]));
  writeFile(campaign, "campaign.md", Buffer.from([0]));
  problems = check(campaign).problems.join("\n");
  assert.match(problems, /256 KiB/);
  assert.match(problems, /wiki\/invalid.md.*UTF-8/);
  assert.match(problems, /campaign.md.*UTF-8/);
  writeFile(campaign, "wiki/a/b/c/d/e/page.md", "Too deep");
  writeFile(campaign, "wiki/places/index.json", "{}");
  writeFile(campaign, "maps/nested/map.png", png);
  problems = check(campaign).problems.join("\n");
  assert.match(problems, /over-deep/);
  assert.match(problems, /only wiki\/index.json/);
  assert.match(problems, /maps\/nested.*nested/);
});

test("checks duplicate media indexes and warns about padded table columns", (context) => {
  const { campaign } = campaignFixture(context);
  writeFile(campaign, "maps/keep.png", png);
  writeJson(campaign, "maps/index.json", { files: [{ file: "keep.png" }, { file: "keep.png" }] });
  writeJson(campaign, "tables/test.json", { formatVersion: 1, tables: [{ ...table, columns: ["Roll", "Rumour"] }] });
  const result = check(campaign);
  assert.match(result.problems.join("\n"), /same file/);
  assert.match(result.notes.join("\n"), /automatic roll column/);
});

test("accepts open-ended and annotated table labels", (context) => {
  const { campaign } = campaignFixture(context);
  writeJson(campaign, "tables/test.json", {
    formatVersion: 1,
    tables: [
      {
        ...table,
        rows: [
          { label: "2-", min: -1000, max: 2, cells: ["Low"] },
          { label: "3-5 HP", min: 3, max: 5, cells: ["Middle"] },
          { label: "6+", min: 6, max: 1000, cells: ["High"] }
        ]
      }
    ]
  });
  assert.deepEqual(check(campaign).problems, []);
});

test("build refuses invalid references and packages nested Wiki files", (context) => {
  const { campaign, root } = campaignFixture(context);
  writeFile(campaign, "wiki/places/keep.md", "# Keep");
  const out = path.join(root, "dist");
  const build = () => spawnSync(process.execPath, ["tools/build.mjs", campaign, "--out", out], { encoding: "utf8" });
  const result = build();
  assert.equal(result.status, 0, result.stderr);
  assert.ok(fs.readFileSync(path.join(out, "karth.devilcampaign.zip")).includes(Buffer.from("wiki/places/keep.md")));
  writeJson(campaign, "encounters/gate.json", { name: "Gate", map: "wiki/places/keep.md" });
  assert.equal(build().status, 1);
});

test("both worked examples remain valid with correctly sized table cells", () => {
  for (const sample of ["sample-vaults-under-vane", "sample-harbour-map-pack"]) {
    const result = check(path.resolve("campaigns", sample));
    assert.deepEqual(result.problems, []);
    assert.deepEqual(result.notes, []);
  }
});

test("allows four Wiki folder levels and a page exactly at the size limit", (context) => {
  const { campaign } = campaignFixture(context);
  writeFile(campaign, "wiki/a/b/c/d/page.md", "x".repeat(256 * 1024));
  assert.deepEqual(check(campaign), { problems: [], notes: [] });
});

test("enforces per-media size limits without reading whole media files", (context) => {
  const { campaign } = campaignFixture(context);
  writeFile(campaign, "maps/large.png", png);
  writeFile(campaign, "audio/large.mp3", Buffer.from("ID3"));
  fs.truncateSync(path.join(campaign, "maps/large.png"), 60 * 1024 ** 2 + 1);
  fs.truncateSync(path.join(campaign, "audio/large.mp3"), 50 * 1024 ** 2 + 1);
  const problems = check(campaign).problems.join("\n");
  assert.match(problems, /large.png.*60 MB/);
  assert.match(problems, /large.mp3.*50 MB/);
});

test("notes unknown dice themes and calendar normalization without refusing", (context) => {
  const { campaign } = campaignFixture(context);
  writeJson(campaign, "room.json", { dice3dTheme: "unknown" });
  writeJson(campaign, "calendar.json", { ...calendar, month: 2, day: 31, segment: 4 });
  const result = check(campaign);
  assert.deepEqual(result.problems, []);
  assert.equal(result.notes.length, 4);
  writeJson(campaign, "room.json", { dice3dTheme: "grim" });
  writeJson(campaign, "calendar.json", calendar);
  assert.deepEqual(check(campaign).notes, []);
  assert.equal(result.notes.length, 4, "later checks must not mutate an earlier result");
});

test("room export versions preserve group visibility and configuration", (context) => {
  const { campaign } = campaignFixture(context);
  const manifest = JSON.parse(fs.readFileSync(path.join(campaign, "manifest.json")));
  const config = { base: "core", modules: ["core"], resolutions: {}, modes: { weather: "snow" } };
  const write = (bundleVersion, room, system = manifest.system) => {
    writeJson(campaign, "manifest.json", { ...manifest, bundleVersion, system });
    writeJson(campaign, "room.json", room);
    return check(campaign).problems.join("\n");
  };
  const shared = { systemConfiguration: config, groupState: { supplies: 2 } };
  const director = { ...shared, groupState: { "$director.clock": 7 } };
  assert.equal(write(3, shared), "");
  assert.equal(write(4, director), "");
  assert.match(write(2, shared), /bundleVersion 3/);
  assert.match(write(3, director), /Director.*bundleVersion 4/);
  assert.match(write(4, director, "*"), /named system/);
  assert.match(write(4, { systemConfiguration: { ...config, unknown: true } }), /systemConfiguration/);
  assert.match(write(4, { groupState: { large: "x".repeat(250_000) } }), /groupState/);
  fs.unlinkSync(path.join(campaign, "manifest.json"));
  assert.match(check(campaign).problems.join("\n"), /named system/);
});

test("checks pregenerated characters and exported NPC overrides", (context) => {
  const { campaign } = campaignFixture(context);
  writeJson(campaign, "characters/hero.json", { name: "Hero", sheet: { hp: 10 } });
  writeJson(campaign, "npcs/minion.json", { name: "Minion", spawned: true, sourceCatalogKey: "id:minion" });
  writeJson(campaign, "encounters/test.json", {
    name: "Test", combatants: [{ npc: "npcs/minion.json", statblockText: { desc: "Ready" }, statblockOverrides: { hp: 2, removed: null } }]
  });
  writeJson(campaign, "items/index.json", { added: [{ name: "Torch", listKey: "equipment", requires: ["core"] }] });
  assert.deepEqual(check(campaign).problems, []);
  writeJson(campaign, "characters/hero.json", { name: "Hero", owner: 1 });
  writeJson(campaign, "npcs/minion.json", { name: "Minion", spawned: true, catalogKey: "name:minion" });
  const errors = check(campaign).problems.join("\n");
  assert.match(errors, /owner/);
  assert.match(errors, /spawned NPC/);
});

test("validates character files once, including index.json, and accepts wizard settings", (context) => {
  const { campaign } = campaignFixture(context);
  writeJson(campaign, "room.json", { theme: "paper", dice3dTheme: "paper", characterWizardOnEntry: false });
  const ok = check(campaign);
  assert.deepEqual(ok.problems, []);
  assert.ok(ok.notes.every(note => !note.includes("paper")));
  for (const name of ["index", "other"]) writeJson(campaign, `characters/${name}.json`, { name: "Row", owner: 42 });
  const errors = check(campaign).problems;
  for (const name of ["index", "other"]) {
    assert.equal(errors.filter(line => line.includes(`characters/${name}.json`)).length, 1);
  }
});
