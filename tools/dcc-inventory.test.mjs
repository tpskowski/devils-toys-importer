import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { check } from "./check.mjs";
import { filesUnder, zip } from "./zip.mjs";
import { inventoryProblems } from "./dcc-inventory.mjs";

const example = path.resolve(import.meta.dirname, "../campaigns/sample-dcc-inventory");
const read = (name) => JSON.parse(fs.readFileSync(path.join(example, "characters", name + ".json")));
const [weapon, , armor, shield, item, legacy] = read("bracken").sheet.dccInventory;

function fixture(t, system = "dcc") {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dcc-check-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const systemRoot = path.join(root, "rules");
  const campaign = path.join(root, "winter");
  const write = (dir, file, value) => fs.writeFileSync(path.join(dir, file), JSON.stringify(value));
  fs.mkdirSync(systemRoot);
  fs.mkdirSync(path.join(campaign, "characters"), { recursive: true });
  write(systemRoot, "devilsystem.json", { app: "devils-toys-system", systemId: system });
  write(systemRoot, "items.json", { lists: {} });
  write(systemRoot, "system.json", {
    id: system, dccAdvancement: system === "dcc" ? { inventory: {} } : undefined,
    characterSheet: { sections: [{ fields: [{ key: "equipment", kind: "textarea" }] }] }
  });
  const manifest = (id) => write(campaign, "manifest.json", {
    app: "devils-toys-campaign", bundleVersion: 2, campaignId: "winter", name: "Winter", system: id
  });
  manifest(system);
  const character = (sheet) => write(campaign, "characters/ash.json", { name: "Ash", sheet });
  const build = () => spawnSync(process.execPath, [path.join(import.meta.dirname, "build.mjs"),
    campaign, "--system", systemRoot, "--out", root], { encoding: "utf8" });
  return { root, campaign, systemRoot, character, manifest, build };
}

test("valid custom and catalogue rows, copies, quantities, carried armor and legacy notes", () => {
  assert.deepEqual(inventoryProblems([]), []);
  assert.deepEqual(inventoryProblems([
    item, legacy, armor, shield, weapon,
    { ...weapon, id: "spare", attack: -100, extraDamage: 100, training: "untrained",
      mode: "missile", twoHanded: true, lightweight: false, closeStrength: true, quantity: 2 },
    { ...armor, id: "carried", equipped: false, ac: -100, speed: 100, penalty: 0 },
    { ...shield, id: "other", equipped: false, quantity: Number.MAX_SAFE_INTEGER }
  ]), []);
  for (const damage of ["0", "999", "d3", "20D100-99", "1d7+0", "d44", "d66", "d24", "d30", "d14"])
    assert.deepEqual(inventoryProblems([{ ...weapon, damage, backstab: damage, training: "auto" }]), []);
});

test("malformed arrays, item types, names and unsafe quantities are rejected", () => {
  for (const value of [null, {}, 0, "sword", [null], [false], [[]], [{}]])
    assert.ok(inventoryProblems(value).length);
  invalid(item, {
    id: ["", "i".repeat(101), 1], name: [" ", "\r", "two\nlines", "x".repeat(301)],
    kind: ["equipment", "shield"], quantity: [0, -1, "1", 1.5, 2 ** 53], notes: [null, []], source: [1, null]
  });
  assert.deepEqual(inventoryProblems([{ ...item, id: "i".repeat(100), name: "x".repeat(300) }]), []);
});

function invalid(base, fields) {
  for (const [key, values] of Object.entries(fields)) {
    for (const value of [...values, ...(key === "source" ? [] : [undefined])]) {
      const problems = inventoryProblems([{ ...base, [key]: value }]);
      assert.ok(problems.some((line) => line.startsWith("sheet.dccInventory[0]." + key + " ")),
        JSON.stringify({ key, value, problems }));
    }
  }
}

test("weapon attacks, damage, training, mode and handedness are typed and bounded", () => {
  assert.deepEqual(inventoryProblems([{ ...weapon, lightweight: true }]), []);
  for (const lightweight of [null, 0, "false"])
    assert.match(inventoryProblems([{ ...weapon, lightweight }]).join(), /lightweight.*boolean/);
  const expressions = [5, null, "1d2", "21d6", "0d4", "1d6+100", "1000", "1d4/1d10", "1d8 + deed die", "2d6+1d4"];
  invalid(weapon, {
    damage: ["", ...expressions], backstab: expressions, attack: [-101, 0.1], extraDamage: [101, "2"],
    training: ["yes", true], mode: ["ranged"], twoHanded: [1], closeStrength: ["false"]
  });
});

test("armor stats, duplicate IDs and independent equipment slots", () => {
  invalid(armor, {
    ac: [101, "2"], speed: [-101, -0.5], penalty: [null, 101], shield: [1], equipped: ["yes"], fumble: ["1", "d9", 8]
  });
  const errors = inventoryProblems([weapon, { ...item, id: weapon.id }, armor, shield,
    { ...armor, id: "mail" }, { ...shield, id: "buckler" }]);
  assert.equal(errors.length, 3);
  assert.match(errors[0], /\[1\]\.id.*duplicates.*\[0\]\.id/);
  assert.match(errors[1], /\[4\]\.equipped.*\[2\].*body armor/);
  assert.match(errors[2], /\[5\]\.equipped.*\[3\].*shield/);
});

test("check and build identify the campaign, PC, file, row, item and property", (t) => {
  const { root, campaign, systemRoot, character, manifest, build } = fixture(t);
  character({ dccInventory: [item, { ...weapon, damage: "invalid" }] });
  const diagnostic = /winter.*characters\/ash.json.*Ash.*sheet\.dccInventory\[1\]\.damage.*Antlers.*antlers/;
  assert.match(check(campaign).problems.join(), diagnostic);
  const refusal = build();
  assert.equal(refusal.status, 1);
  assert.match(refusal.stderr, diagnostic);
  assert.ok(!fs.existsSync(path.join(root, "winter.devilcampaign.zip")));
  manifest("*");
  assert.match(check(campaign).problems.join(), diagnostic);
  assert.match(check(campaign, { systemRoot }).problems.join(), diagnostic);
  fs.unlinkSync(path.join(campaign, "manifest.json"));
  assert.match(check(campaign).problems.join(), diagnostic);
  assert.match(check(campaign, { systemRoot }).problems.join(), diagnostic);
});

test("a different system retains unrelated builder data", (t) => {
  const { campaign, systemRoot, character } = fixture(t, "other");
  character({ dccInventory: { reserved: true }, equipment: "rope" });
  assert.deepEqual(check(campaign, { systemRoot }).problems, []);
  character({ equipment: [] });
  assert.match(check(campaign, { systemRoot }).problems.join(), /equipment must be text/);
});

test("building preserves legacy descriptions, aliases, custom gear and manually adjusted totals", (t) => {
  const { root, campaign, systemRoot, character, build } = fixture(t);
  for (const sheet of [
    read("quill").sheet,
    { ...read("bracken").sheet, armorClass: 19, speed: "20 ft", fumbleDie: "1d16", dccArmorPenalty: -7,
      dccLegacyPossessions: { weapons: "Original antlers", equipment: "A letter, sealed" }, builderData: { xp: 45 } }
  ]) {
    character(sheet);
    assert.deepEqual(check(campaign, { systemRoot }).problems, []);
    const expected = zip(filesUnder(campaign));
    const result = build();
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(fs.readFileSync(path.join(root, "winter.devilcampaign.zip")), expected);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(campaign, "characters/ash.json"))).sheet, sheet);
  }
});

test("conflicting prose survives in the ZIP without replacing a previous backup or duplicating generated labels", (t) => {
  const { root, campaign, character, build } = fixture(t);
  const dccInventory = [weapon, shield, { ...item, id: "import-equipment" }];
  const sheet = { dccInventory, dccLegacyPossessions: { equipment: "Diary" },
    equipment: "A custom harness, red silk", armor: "Shield", weapons: "Antlers (1d8)" };
  character(sheet);
  const result = build();
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /equipment.*legacy note/);
  const archive = fs.readFileSync(path.join(root, "winter.devilcampaign.zip"));
  const files = filesUnder(campaign);
  const key = "characters/ash.json";
  assert.deepEqual(JSON.parse(files.get(key)).sheet, sheet);
  const prepared = { ...sheet, dccInventory: [...dccInventory, {
    id: "import-equipment-2", kind: "legacy", name: "equipment", quantity: 1, notes: sheet.equipment
  }] };
  files.set(key, Buffer.from(JSON.stringify({ name: "Ash", sheet: prepared }, null, 2) + "\n"));
  assert.deepEqual(archive, zip(files));
  character(prepared);
  assert.deepEqual(check(campaign).notes, []);
});

test("each generated label covers one occurrence and only unmatched lines become a note", (t) => {
  const { campaign, character } = fixture(t);
  const rope = { ...item, name: "Rope", quantity: 1 };
  const sheet = { dccInventory: [rope], equipment: "Rope\r\nRope", dccLegacyPossessions: { equipment: "Diary" } };
  function prepare(input) {
    character(input);
    const preparedFiles = new Map();
    assert.deepEqual(check(campaign, { preparedFiles }).problems, []);
    const content = preparedFiles.get("characters/ash.json");
    return content && JSON.parse(content).sheet;
  }
  const saved = prepare(sheet);
  assert.equal(saved.dccInventory.length, 2);
  assert.equal(saved.dccInventory[1].notes, "Rope");
  assert.deepEqual(saved.dccLegacyPossessions, sheet.dccLegacyPossessions);
  assert.equal(prepare(saved), undefined);
  const pair = { ...sheet, dccInventory: [rope, { ...rope, id: "spare" }] };
  assert.equal(prepare(pair), undefined);
  const mixed = prepare({ ...pair, equipment: "Rope\nLetter, sealed\nRope\nRope" });
  assert.equal(mixed.dccInventory[2].notes, "Letter, sealed\nRope");
});

test("the save limit includes armor fields added after the inventory labels", (t) => {
  const { campaign, character, build } = fixture(t);
  const sheet = { ...read("bracken").sheet, characterNotes: "" };
  const withLabels = { ...sheet, weapons: "Antlers (1d8)\nHooves (1d6)", armor: "Winter barding\nShield",
    equipment: "Silver bell × 3", dccLegacyPossessions: {} };
  sheet.characterNotes = "x".repeat(250_000 - JSON.stringify(withLabels).length);
  character(sheet);
  assert.match(check(campaign).problems.join(), /dccInventory.*250,000/);
  assert.equal(build().status, 1);

  const exported = { ...withLabels, armorClass: 17, speed: "25 ft", dccArmorPenalty: -7, fumbleDie: "1d16" };
  exported.characterNotes = "x".repeat(250_000 - JSON.stringify(exported).length);
  character(exported);
  assert.deepEqual(check(campaign).problems, []);
});

test("a sheet small enough to upload can still be too large to save after TDT generates labels", (t) => {
  const { campaign, character } = fixture(t);
  character({ dccInventory: Array.from({ length: 400 }, (_, id) => ({ ...item, id: String(id), name: "a".repeat(300) })) });
  assert.match(check(campaign).problems.join(), /dccInventory.*250,000/);
});
