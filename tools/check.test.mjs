import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { check } from "./check.mjs";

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
