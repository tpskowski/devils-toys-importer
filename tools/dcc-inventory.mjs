// Mirrors TDT shared/src/dcc-inventory.ts (validInventory and validDamage).
// The server owns conversion and armor arithmetic. Keep the original sheet
// intact, especially the distinction between absent fields and empty values.
import { DIE_SIDES } from "./campaign-schema.mjs";

const die = new RegExp(`^(?:[1-9]|1[0-9]|20)?d(?:${DIE_SIDES})(?:[+-]\\d{1,2})?$`, "i");
const validDie = (value) => typeof value === "string" && die.test(value);
const damage = (value) => validDie(value) || (typeof value === "string" && /^\d{1,3}$/.test(value));
const dieHint = "a supported die (1–20 dice, optional signed modifier of up to two digits, e.g. 1d8+2)";
const damageHint = `${dieHint} or a string of 1–3 digits`;

export function inventoryProblems(rows) {
  const key = "sheet.dccInventory";
  if (!Array.isArray(rows)) return [`${key} must be an array.`];
  const issues = [];
  const ids = new Map();
  const equipped = new Map();
  for (const [index, item] of rows.entries()) {
    const at = `${key}[${index}]`;
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      issues.push(`${at} must be an item object.`);
      continue;
    }
    const label = [item.name, item.id].filter((part) => typeof part === "string" && part)
      .map((part) => JSON.stringify(part.slice(0, 100))).join(", ");
    const issue = (property, message) =>
      issues.push(`${at}.${property}${label ? ` (${label})` : ""} ${message}.`);
    function modifiers(...properties) {
      for (const property of properties)
        if (!Number.isInteger(item[property]) || Math.abs(item[property]) > 100)
          issue(property, "must be an integer from -100 to 100");
    }
    function flags(...properties) {
      for (const property of properties)
        if (typeof item[property] !== "boolean") issue(property, "must be a boolean");
    }

    if (typeof item.id !== "string" || !item.id || item.id.length > 100)
      issue("id", "must be a string of 1–100 characters");
    else if (ids.has(item.id)) issue("id", `duplicates ${ids.get(item.id)}.id`);
    else ids.set(item.id, at);
    if (typeof item.name !== "string" || !item.name.trim() || /[\r\n]/.test(item.name) || item.name.length > 300)
      issue("name", "must be nonblank, single-line text of at most 300 characters");
    if (typeof item.notes !== "string") issue("notes", 'must be text (use "" for none)');
    if (item.source !== undefined && typeof item.source !== "string") issue("source", "must be text if present");
    if (!Number.isSafeInteger(item.quantity) || item.quantity < 1)
      issue("quantity", "must be a positive safe integer");

    if (item.kind === "weapon") {
      if (!damage(item.damage)) issue("damage", `must be ${damageHint}`);
      if (item.backstab !== "" && !damage(item.backstab)) issue("backstab", `must be "" or ${damageHint}`);
      modifiers("attack", "extraDamage");
      if (!["auto", "trained", "untrained"].includes(item.training))
        issue("training", 'must be "auto", "trained" or "untrained"');
      if (!["melee", "missile"].includes(item.mode)) issue("mode", 'must be "melee" or "missile"');
      flags("twoHanded", "closeStrength");
      if (item.lightweight !== undefined) flags("lightweight");
    } else if (item.kind === "armor") {
      modifiers("ac", "speed", "penalty");
      if (!validDie(item.fumble)) issue("fumble", `must be ${dieHint}`);
      flags("shield", "equipped");
      if (item.equipped === true && typeof item.shield === "boolean") {
        const slot = item.shield ? "shield" : "body armor";
        if (equipped.has(slot)) issue("equipped", `conflicts with ${equipped.get(slot)} (already wearing ${slot})`);
        else equipped.set(slot, at);
      }
    } else if (item.kind !== "item" && item.kind !== "legacy") {
      issue("kind", 'must be "weapon", "armor", "item" or "legacy"');
    }
  }
  return issues;
}

// Each generated label accounts for one line, even when several items share a name.
function unmatchedText(text, labels) {
  const remaining = new Map();
  for (const label of labels) remaining.set(label, (remaining.get(label) ?? 0) + 1);
  const lines = text.split(/\r?\n/);
  const unmatched = lines.filter((line) => {
    const count = remaining.get(line);
    if (!count) return true;
    remaining.set(line, count - 1);
    return false;
  });
  return unmatched.length === lines.length ? text : unmatched.join("\n");
}

// Only the sizing copy gets placeholders. TDT determines the actual AC and
// speed from the character, ancestry and Luck. Reserve a full JSON number for
// each unknown total, but count already initialized exports at their exact size.
function projectArmor(sheet, worn) {
  const penalty = worn.reduce((total, row) => total + row.penalty, 0);
  const fumble = (worn.find((row) => !row.shield) ?? worn[0])?.fumble;
  const initialized = sheet.dccArmorPenalty === penalty && sheet.fumbleDie === fumble;
  sheet.dccArmorPenalty = penalty;
  if (!worn.length) return;
  sheet.fumbleDie = fumble;
  if (!initialized || !Number.isSafeInteger(sheet.armorClass)) sheet.armorClass = -Number.MAX_VALUE;
  if (!initialized || !String(sheet.speed ?? "").trim()) sheet.speed = -Number.MAX_VALUE + " ft";
}

// TDT's gearPatch regenerates all three text fields and only takes a backup
// once. If someone added prose after that backup, keep it as an editable
// legacy note in the ZIP. Never parse arbitrary descriptions as equipment.
export function preservePossessions(sheet) {
  const rows = sheet.dccInventory;
  const backup = sheet.dccLegacyPossessions;
  const labels = { weapons: [], armor: [], equipment: [] };
  const ids = new Set();
  for (const row of rows) {
    ids.add(row.id);
    if (row.kind === "legacy") continue;
    const quantity = row.quantity > 1 ? ` × ${row.quantity}` : "";
    if (row.kind === "weapon") {
      const damage = row.damage + (row.backstab ? "/" + row.backstab : "");
      labels.weapons.push(`${row.name} (${damage})${quantity}`);
    } else if (row.kind === "armor" && row.equipped) labels.armor.push(row.name + quantity);
    else labels.equipment.push(row.name + quantity);
  }
  const mirrors = {};
  const originals = {};
  const extra = [];
  for (const [field, lines] of Object.entries(labels)) {
    mirrors[field] = lines.join("\n");
    const text = sheet[field];
    originals[field] = text;
    if (!backup || typeof text !== "string" || !text.trim() || text === backup[field]) continue;
    const notes = unmatchedText(text, lines);
    if (!notes.trim()) continue;
    if (rows.some((row) => row.kind === "legacy" && row.name === field &&
      (row.notes === text || row.notes === notes))) continue;
    let id = "import-" + field;
    for (let n = 2; ids.has(id); n++) id = "import-" + field + "-" + n;
    extra.push({ id, kind: "legacy", name: field, quantity: 1, notes });
  }
  const prepared = extra.length ? { ...sheet, dccInventory: [...rows, ...extra] } : sheet;
  // Generated labels and the backup also count against the server's edit limit.
  const projected = { class: "zero", ...prepared, ...mirrors, dccLegacyPossessions: backup || originals };
  projectArmor(projected, rows.filter((row) => row.kind === "armor" && row.equipped));
  return { prepared, extra, projected };
}
