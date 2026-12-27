// Opt-in end-to-end test. TDT's own harness starts and tears down a temporary
// loopback server, SQLite database and installed systems for this run.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

if (process.argv.length !== 4) throw new Error("Usage: node tools/test-dcc-import.mjs <built TDT> <DCC repository>");
const [tdt, dcc] = process.argv.slice(2).map((dir) => path.resolve(dir));
const example = path.resolve(import.meta.dirname, "../campaigns/sample-dcc-inventory");
const { runSmoke } = await import(pathToFileURL(path.join(tdt, "scripts/harness.mjs")));
const version = JSON.parse(fs.readFileSync(path.join(dcc, "devilsystem.json"))).version;
process.chdir(tdt); // The harness launches server/dist/index.js relative to cwd.

await runSmoke("Campaign importer / DCC " + version, async ({ dataDir, setup, installSystem, request, redeem }) => {
  const campaign = path.join(dataDir, "source");
  fs.cpSync(example, campaign, { recursive: true });
  const characters = path.join(campaign, "characters");
  const warrior = JSON.parse(fs.readFileSync(path.join(characters, "bracken.json"))).sheet;
  const thief = JSON.parse(fs.readFileSync(path.join(characters, "quill.json"))).sheet;
  const combat = JSON.parse(fs.readFileSync(path.join(dcc, "system.json"))).dccAdvancement.combat;
  function variant(name, sheet) {
    fs.writeFileSync(path.join(characters, name + ".json"), JSON.stringify({ name, sheet }));
  }
  const knife = { ...warrior.dccInventory[0], id: "knife", name: "Ice shard", damage: "1d4", lightweight: true };
  variant("Adjusted", { ...warrior, dccInventory: [...warrior.dccInventory, knife],
    armorClass: 19, speed: "20 ft", characterNotes: "Blessed",
    dccLegacyPossessions: { equipment: "Original journal" }, equipment: "New letter, seal broken" });
  // Both matching derived values identify an export, even if manual totals equal base values.
  variant("Exported", { ...warrior, dccArmorPenalty: -7, fumbleDie: "1d16" });
  variant("Lucky", { ...warrior, armorClass: undefined, speed: undefined, ancestry: "dwarf",
    agility: 14, startingLuck: 8, luckyRoll: "Charmed house: Armor Class" });
  const attacks = "Antlers • deed die +1 attack • 1d8 + deed die damage\nHooves • deed die +1 attack • 1d6 + deed die damage";
  variant("Legacy", { ...warrior, dccInventory: undefined, weapons: attacks, armor: "Banded mail", treasure: "25 gp" });
  for (const tool of ["check", "build"]) {
    const args = [path.join(import.meta.dirname, tool + ".mjs"), campaign, "--system", dcc];
    if (tool === "build") args.push("--out", dataDir);
    execFileSync(process.execPath, args, { stdio: "inherit" });
  }

  const gm = await setup("InventoryGM", "inventory-judge-password");
  await installSystem(gm.cookie, dcc);
  const filename = "sample-dcc-inventory.devilcampaign.zip";
  const archive = fs.readFileSync(path.join(dataDir, filename));
  function upload(url) {
    const form = new FormData();
    form.append("campaign", new Blob([archive], { type: "application/zip" }), filename);
    return request(url, { method: "POST", headers: { cookie: gm.cookie }, body: form }, 201);
  }
  const { room, imported } = await upload("/api/rooms/from-campaign");
  assert.equal(imported.characters.added, 6);
  const url = "/api/rooms/" + room.id;
  const send = (route, body, user, status = 200, method = "POST") =>
    request(url + route, { method, headers: user.headers, body: JSON.stringify(body) }, status);
  const { invitation } = await send("/invitations", { username: "Courier" }, gm, 201);
  const player = await redeem(invitation.token, "courier-player-password");
  const list = async () => (await request(url + "/characters", { headers: player.headers })).characters;
  const pool = await list();
  const pc = (name) => "/characters/" + pool.find((c) => c.name === name).id;
  const reload = async (name) => (await list()).find((c) => c.name === name).sheet;
  const save = async (name, sheet) => {
    await send(pc(name), { sheet }, player, 200, "PATCH");
    return reload(name);
  };
  const wear = async (name, ...ids) => {
    const sheet = await reload(name);
    sheet.dccInventory = sheet.dccInventory.map((item) =>
      item.kind === "armor" ? { ...item, equipped: ids.includes(item.id) } : item);
    return save(name, sheet);
  };
  const stats = (sheet, ...expected) => assert.deepEqual(
    [sheet.armorClass, sheet.speed, sheet.fumbleDie, sheet.dccArmorPenalty], expected);
  for (const character of pool) await send(pc(character.name) + "/claim", {}, player);

  const first = await reload("Bracken");
  stats(first, 17, "25 ft", "1d16", -7);
  assert.deepEqual(first.dccInventory, warrior.dccInventory);
  assert.equal(first.equipment, "Silver bell × 3");
  const edited = await save("Bracken", { ...first, characterNotes: "Delivered", hpCurrent: 12 });
  assert.equal(edited.characterNotes, "Delivered");
  assert.equal(edited.hpCurrent, 12);
  stats(edited, 17, "25 ft", "1d16", -7);
  // A shield prevents using a two-handed weapon, but carrying one is legal.
  const heavy = { ...warrior.dccInventory[0], id: "staff", name: "Ice staff", twoHanded: true,
    attack: 2, extraDamage: 3 };
  await save("Bracken", { ...edited, dccInventory: [...edited.dccInventory, heavy] });
  const swing = { itemId: "staff", weapon: "Ice staff (1d8)", damage: "1d8", mode: "melee", sides: 20, adjustment: 0 };
  await send(pc("Bracken") + "/weapon-attack", swing, player, 400);
  for (const weapon of warrior.dccInventory.filter((i) => i.kind === "weapon")) {
    const { message } = await send(pc("Bracken") + "/weapon-attack", {
      itemId: weapon.id, weapon: weapon.name + " (" + weapon.damage + ")", damage: weapon.damage,
      mode: weapon.mode, sides: 20, adjustment: 0, mightyDeed: { name: "Blinding Attacks" }
    }, player);
    assert.match(message.detail, /melee \+1/);
    assert.equal(message.dccAttack.mightyDeed.name, "Blinding Attacks");
    assert.ok(message.dccAttack.deed.total >= 1);
    const damage = message.dccAttack.actions.damage;
    if (damage) assert.equal(damage.modifier, 1 + message.dccAttack.deed.total);
  }
  stats(await wear("Bracken", "shield"), 11, "30 ft", "1d8", -1);
  stats(await wear("Bracken"), 10, "30 ft", "1d4", 0);
  const { message } = await send(pc("Bracken") + "/weapon-attack", swing, player);
  assert.match(message.detail, /melee \+3/);
  if (message.dccAttack.actions.damage)
    assert.equal(message.dccAttack.actions.damage.modifier, 4 + message.dccAttack.deed.total);
  stats(await wear("Bracken", "barding"), 16, "25 ft", "1d16", -6);
  stats(await wear("Bracken", "shield", "barding"), 17, "25 ft", "1d16", -7);
  stats(await reload("Lucky"), 17, "15 ft", "1d16", -7);
  stats(await reload("Exported"), 10, "30 ft", "1d16", -7);
  stats(await reload("Adjusted"), 19, "20 ft", "1d16", -7);
  const adjusted = await wear("Adjusted");
  stats(adjusted, 12, "25 ft", "1d4", 0);
  assert.equal(adjusted.characterNotes, "Blessed");
  assert.equal(adjusted.dccLegacyPossessions.equipment, "Original journal");
  assert.ok(adjusted.dccInventory.some((i) => i.kind === "legacy" && i.notes === "New letter, seal broken"));
  if (combat.twoWeaponFighting) {
    const pair = { itemId: "antlers", weapon: "Antlers (1d8)", mode: "melee", damage: "1d8", sides: 14,
      adjustment: 0, offhand: { itemId: "knife", weapon: "Ice shard (1d4)", damage: "1d4", sides: 12 } };
    const result = await send(pc("Adjusted") + "/weapon-attack", pair, player);
    assert.equal(result.messages.length, 2);
  }
  stats(await wear("Adjusted", "shield", "barding"), 19, "20 ft", "1d16", -7);

  // The shop is a real inventory edit. It runs the tabletop's legacy conversion.
  async function purchase(name) {
    await send(pc(name) + "/shop", { purchases: { "dcc/shield": 1 } }, player);
    return reload(name);
  }
  const old = await reload("Legacy");
  assert.equal(old.dccInventory, undefined);
  stats(old, 16, "25 ft", "1d16", -6);
  const converted = await purchase("Legacy");
  stats(converted, 16, "25 ft", "1d16", -6);
  assert.equal(converted.dccLegacyPossessions.weapons, attacks);
  assert.deepEqual(converted.dccInventory.filter((i) => i.kind === "weapon")
    .map((i) => [i.name, i.damage, i.attack, i.training]),
    [["Antlers", "1d8", 0, "trained"], ["Hooves", "1d6", 0, "trained"]]);

  const quill = await purchase("Quill");
  stats(quill, 14, "30 ft", "1d8", -1);
  assert.equal(quill.dccLegacyPossessions.equipment, thief.equipment);
  assert.equal(quill.dccInventory.find((i) => i.kind === "legacy").notes, "An old letter, signed by the judge");
  assert.equal(quill.dccInventory.find((i) => i.name === "Wax seal").quantity, 3);
  const dart = quill.dccInventory.find((i) => i.source === "dcc/dart");
  assert.deepEqual([dart.name, dart.mode, dart.closeStrength], ["Quill (as dart)", "missile", true]);
  assert.equal(quill.dccInventory.find((i) => i.source === "dcc/dagger").backstab, "1d10");
  const shot = await send(pc("Quill") + "/weapon-attack", {
    itemId: dart.id, weapon: "Quill (as dart) (1d4)", damage: "1d4", mode: dart.mode, sides: 20, adjustment: 0
  }, player);
  assert.match(shot.message.detail, /missile \+3/);
  const stealth = await send(pc("Quill") + "/check", { key: "sneakSilently" }, player);
  assert.match(stealth.message.body, /1d20\+2/);

  const { token } = await upload(url + "/campaign/stage");
  await send("/campaign/" + token + "/apply", {}, gm);
  assert.equal((await list()).length, 6);
  assert.equal((await reload("Bracken")).hpCurrent, 12);
  assert.deepEqual(await reload("Quill"), quill);
}, { env: { HOST: "127.0.0.1" } });
