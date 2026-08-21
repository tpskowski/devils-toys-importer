import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

/**
 * What the importer would refuse, said before anybody uploads anything.
 *
 * This is a courtesy rather than the authority — The Devil's Toys decides, and
 * it knows things this cannot, such as which statblock fields a system declares
 * or which tags a server has. What it does know is the shape of the format, and
 * shape is what a bundle written by hand or by a language model gets wrong.
 *
 * It is deliberately noisy about the near-misses that are hardest to see:
 * unknown keys, which most of these files refuse outright, and paths that point
 * at nothing.
 */

const FOLDERS = {
  maps: [".png", ".jpg", ".jpeg", ".webp"],
  scenes: [".png", ".jpg", ".jpeg", ".webp"],
  references: [".png", ".jpg", ".jpeg", ".webp", ".md"],
  audio: [".mp3"],
  playlists: [".json"],
  npcs: [".json"],
  encounters: [".json"],
  items: [".json"],
  hirelings: [".png", ".jpg", ".jpeg", ".webp", ".json"],
  assets: [".png", ".jpg", ".jpeg", ".webp", ".json"],
  obligations: [".json"],
  tables: [".json"]
};

const ROOT_FILES = ["manifest.json", "campaign.md", "room.json", "calendar.json"];
const THEMES = ["heroic", "digital", "used", "grim", "shinji", "production-type"];
/** The dice the roller has, in step with SUPPORTED_DIE_SIDES in the application. */
const DICE = /^\d*d(100|66|44|30|20|12|10|8|6|5|4)$/;

const problems = [];
const notes = [];
const fail = (where, message) => problems.push(`${where}: ${message}`);
const note = (where, message) => notes.push(`${where}: ${message}`);

/** The keys each strict file may carry, and which of them must be there. */
const SCHEMAS = {
  "room.json": { keys: ["name", "theme", "calendarEnabled", "musicEnabled", "mapNotationEnabled"], required: [] },
  index: { keys: ["files"], required: ["files"] },
  indexEntry: { keys: ["file", "name", "artist", "title", "album"], required: ["file"] },
  playlist: { keys: ["name", "sortOrder", "tracks"], required: ["name"] },
  npc: { keys: ["name", "notes", "statblock"], required: ["name"] },
  encounter: {
    keys: ["name", "notes", "individualInitiative", "map", "zones", "sides", "combatants"],
    required: ["name"]
  },
  combatant: { keys: ["npc", "hireling", "name", "side", "zone", "sortOrder"], required: [] },
  side: { keys: ["side", "initiative"], required: ["side"] },
  items: { keys: ["added", "retired"], required: [] },
  item: { keys: ["listKey", "name", "spec", "detail", "cost", "category"], required: ["listKey", "name"] },
  hireling: { keys: ["name", "sortOrder", "sheet", "portrait"], required: [] },
  asset: { keys: ["kind", "name", "sortOrder", "sheet", "portrait"], required: [] },
  obligation: { keys: ["name", "owedTo", "amount", "details", "sortOrder"], required: [] }
};

function checkShape(where, value, schema) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return fail(where, "should be a JSON object.");
  for (const key of Object.keys(value))
    if (!schema.keys.includes(key))
      fail(where, `has "${key}", which this file may not carry. Allowed: ${schema.keys.join(", ")}.`);
  for (const key of schema.required) if (value[key] === undefined) fail(where, `is missing "${key}".`);
}

function readJson(root, relative) {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, relative), "utf8"));
  } catch (cause) {
    fail(relative, `is not readable JSON — ${cause.message}`);
    return undefined;
  }
}

const listFiles = (root, folder) => {
  const full = path.join(root, folder);
  if (!fs.existsSync(full)) return [];
  return fs
    .readdirSync(full, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .sort();
};

/**
 * The parts of a live system definition that decide whether campaign data will
 * survive an import. Keeping this derived from system.json means the checker
 * follows a system when its author adds a field or a new kind of shared asset.
 */
function readSystemContext(systemRoot) {
  const read = (file) => {
    try {
      return JSON.parse(fs.readFileSync(path.join(systemRoot, file), "utf8"));
    } catch (cause) {
      fail(`system ${file}`, `is not readable JSON under "${systemRoot}" — ${cause.message}`);
      return undefined;
    }
  };

  const marker = read("devilsystem.json");
  const definition = read("system.json");
  const catalogue = read("items.json");
  if (!marker || !definition || !catalogue) return undefined;

  if (marker.app !== "devils-toys-system")
    fail("system devilsystem.json", 'must have "app": "devils-toys-system".');
  if (!definition.id) fail("system system.json", 'must have an "id".');
  if (marker.systemId !== definition.id)
    fail(
      "system system.json",
      `declares "${definition.id ?? ""}", but devilsystem.json declares "${marker.systemId ?? ""}".`
    );

  const statblockFields = new Map((definition.npcStatblock?.fields ?? []).map((field) => [field.key, field]));
  const listKeys = new Set((definition.characterSheet?.lists ?? []).map((list) => list.key));
  const sideIds = new Set((definition.initiative?.sides ?? []).map((side) => side.id));
  const declaredAssets = definition.groupPage?.groupAssets ?? [];
  const assetKinds = new Set(
    declaredAssets.length
      ? declaredAssets.map((asset) => asset.kind)
      : definition.groupPage?.starshipSheet
        ? ["starship"]
        : []
  );
  const catalogueIds = new Set(
    Object.values(catalogue.lists ?? {}).flatMap((items) =>
      Array.isArray(items) ? items.map((item) => item?.id).filter(Boolean) : []
    )
  );

  return {
    id: definition.id,
    name: definition.name ?? definition.id,
    statblockFields,
    listKeys,
    sideIds,
    assetKinds,
    catalogueIds,
    hasHirelings: Boolean(definition.groupPage?.hirelings),
    allowIndividualInitiative: Boolean(definition.initiative?.allowIndividualVariant)
  };
}

export function check(root, { systemRoot } = {}) {
  problems.length = 0;
  notes.length = 0;

  if (!fs.existsSync(root)) {
    fail(root, "does not exist.");
    return { problems, notes };
  }

  const system = systemRoot ? readSystemContext(path.resolve(systemRoot)) : undefined;

  /* ---- the shape of the directory --------------------------------------- */

  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!FOLDERS[entry.name])
        fail(`${entry.name}/`, `is not a folder a campaign may carry. The folders are ${Object.keys(FOLDERS).join(", ")}.`);
      continue;
    }
    if (!ROOT_FILES.includes(entry.name))
      fail(entry.name, `is not one of the files a campaign may hold outside a folder (${ROOT_FILES.join(", ")}).`);
  }

  for (const [folder, extensions] of Object.entries(FOLDERS)) {
    const full = path.join(root, folder);
    if (!fs.existsSync(full)) continue;
    for (const entry of fs.readdirSync(full, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        fail(`${folder}/${entry.name}/`, "is nested; a campaign's folders hold files directly.");
        continue;
      }
      const extension = path.extname(entry.name).toLowerCase();
      if (entry.name !== "index.json" && !extensions.includes(extension))
        fail(`${folder}/${entry.name}`, `is not one of ${extensions.join(" ")}, which is what "${folder}" holds.`);
    }
  }

  /* ---- what is actually in the files ------------------------------------- */

  const manifest = fs.existsSync(path.join(root, "manifest.json")) ? readJson(root, "manifest.json") : undefined;
  if (manifest) {
    if (manifest.app !== "devils-toys-campaign") fail("manifest.json", 'must have "app": "devils-toys-campaign".');
    if (manifest.bundleVersion !== 1) fail("manifest.json", 'must have "bundleVersion": 1.');
    if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(manifest.campaignId ?? ""))
      fail("manifest.json", '"campaignId" must be lower-case letters, digits, and dashes.');
    if (!manifest.name) fail("manifest.json", 'must have a "name".');
    if (manifest.system !== "*" && !/^[a-z][a-z0-9-]{1,31}$/.test(manifest.system ?? ""))
      fail("manifest.json", '"system" must be a system id, or "*" for a campaign that needs none.');
    if (system && manifest.system !== "*" && manifest.system !== system.id)
      fail(
        "manifest.json",
        `names the system "${manifest.system}", but --system points at ${system.name} ("${system.id}").`
      );
  } else {
    note("manifest.json", "is absent, so this campaign is named after its zip and cannot be revised in place.");
  }

  const room = fs.existsSync(path.join(root, "room.json")) ? readJson(root, "room.json") : undefined;
  if (room) {
    checkShape("room.json", room, SCHEMAS["room.json"]);
    if (room.theme && !THEMES.includes(room.theme))
      note("room.json", `names the theme "${room.theme}", which is not one this application has. It will be ignored.`);
  }

  const calendar = fs.existsSync(path.join(root, "calendar.json")) ? readJson(root, "calendar.json") : undefined;
  if (calendar) {
    for (const key of [
      "year",
      "month",
      "day",
      "segment",
      "daysPerWeek",
      "daysPerMonth",
      "dayNames",
      "monthNames",
      "segmentNames",
      "events"
    ])
      if (calendar[key] === undefined) fail("calendar.json", `is missing "${key}".`);
    if (Array.isArray(calendar.monthNames) && typeof calendar.month === "number" && calendar.month >= calendar.monthNames.length)
      fail("calendar.json", `"month" is ${calendar.month}, which is past the end of monthNames (it counts from 0).`);
    for (const event of calendar.events ?? [])
      if (!["holiday", "weekly", "biweekly", "monthly"].includes(event?.cadence))
        fail("calendar.json", `event "${event?.name ?? "?"}" needs a cadence of holiday, weekly, biweekly, or monthly.`);
  }

  /* ---- media, and the things that point at it ---------------------------- */

  const mediaPaths = new Set();
  for (const folder of ["maps", "scenes", "references", "audio"]) {
    const files = listFiles(root, folder).filter((file) => file !== "index.json");
    for (const file of files) mediaPaths.add(`${folder}/${file}`);

    if (!fs.existsSync(path.join(root, folder, "index.json"))) continue;
    const index = readJson(root, `${folder}/index.json`);
    if (!index) continue;
    checkShape(`${folder}/index.json`, index, SCHEMAS.index);
    for (const entry of index.files ?? []) {
      checkShape(`${folder}/index.json`, entry, SCHEMAS.indexEntry);
      if (entry?.file && !files.includes(entry.file))
        fail(`${folder}/index.json`, `names "${entry.file}", which the folder does not hold.`);
    }
  }

  const npcPaths = new Set(listFiles(root, "npcs").map((file) => `npcs/${file}`));
  const hirelingPaths = new Set(listFiles(root, "hirelings").filter((file) => file.endsWith(".json")).map((file) => `hirelings/${file}`));

  for (const file of listFiles(root, "playlists")) {
    const relative = `playlists/${file}`;
    const playlist = readJson(root, relative);
    if (!playlist) continue;
    checkShape(relative, playlist, SCHEMAS.playlist);
    for (const track of playlist.tracks ?? [])
      if (!mediaPaths.has(track)) fail(relative, `names "${track}", which the bundle does not contain.`);
  }

  for (const file of listFiles(root, "npcs")) {
    const relative = `npcs/${file}`;
    const npc = readJson(root, relative);
    if (!npc) continue;
    checkShape(relative, npc, SCHEMAS.npc);
    if (npc.statblock !== undefined && (!npc.statblock || typeof npc.statblock !== "object" || Array.isArray(npc.statblock)))
      fail(relative, 'needs "statblock" to be a JSON object.');
    if (system && npc.statblock && typeof npc.statblock === "object" && !Array.isArray(npc.statblock)) {
      for (const [key, value] of Object.entries(npc.statblock)) {
        const field = system.statblockFields.get(key);
        if (!field) {
          fail(relative, `has the unknown ${system.name} statblock field "${key}", which the importer will drop.`);
          continue;
        }
        if (field.kind === "number" && typeof value !== "number")
          fail(relative, `${field.label ?? key} must be a number for ${system.name}.`);
        if (field.kind === "text" && typeof value !== "string")
          fail(relative, `${field.label ?? key} must be text for ${system.name}.`);
      }
    }
  }

  for (const file of listFiles(root, "encounters")) {
    const relative = `encounters/${file}`;
    const encounter = readJson(root, relative);
    if (!encounter) continue;
    checkShape(relative, encounter, SCHEMAS.encounter);
    if (encounter.map && !mediaPaths.has(encounter.map))
      fail(relative, `names the map "${encounter.map}", which the bundle does not contain.`);
    if (system && encounter.individualInitiative && !system.allowIndividualInitiative)
      fail(relative, `${system.name} does not allow individual initiative, so the importer will skip this encounter.`);
    for (const side of encounter.sides ?? []) {
      checkShape(relative, side, SCHEMAS.side);
      if (system && side?.side && !system.sideIds.has(side.side))
        fail(relative, `names the side "${side.side}", which ${system.name} does not declare.`);
    }
    const zones = new Set(encounter.zones ?? []);
    for (const combatant of encounter.combatants ?? []) {
      checkShape(relative, combatant, SCHEMAS.combatant);
      if (Boolean(combatant?.npc) === Boolean(combatant?.hireling))
        fail(relative, "has a combatant that is neither one NPC nor one hireling.");
      if (combatant?.npc && !npcPaths.has(combatant.npc))
        fail(relative, `names "${combatant.npc}", which the bundle does not contain.`);
      if (combatant?.hireling && !hirelingPaths.has(combatant.hireling))
        fail(relative, `names "${combatant.hireling}", which the bundle does not contain.`);
      if (combatant?.zone && !zones.has(combatant.zone))
        fail(relative, `names the zone "${combatant.zone}", which it does not declare.`);
      if (system && combatant?.side && !system.sideIds.has(combatant.side))
        fail(relative, `has a combatant on side "${combatant.side}", which ${system.name} does not declare.`);
    }
  }

  /* ---- gear, the party, and its debts ------------------------------------ */

  for (const file of listFiles(root, "items")) {
    if (file !== "index.json") {
      note(`items/${file}`, "is not read — a campaign's gear is listed in items/index.json.");
      continue;
    }
    const items = readJson(root, "items/index.json");
    if (!items) continue;
    checkShape("items/index.json", items, SCHEMAS.items);
    for (const item of items.added ?? []) {
      checkShape("items/index.json", item, SCHEMAS.item);
      if (system && item?.listKey && !system.listKeys.has(item.listKey))
        fail(
          "items/index.json",
          `puts "${item.name ?? "an item"}" in "${item.listKey}", which is not a ${system.name} character list.`
        );
    }
    for (const id of items.retired ?? [])
      if (system && !system.catalogueIds.has(id))
        fail("items/index.json", `retires "${id}", which is not in ${system.name}'s item catalogue.`);
  }

  for (const [folder, schema] of [
    ["hirelings", SCHEMAS.hireling],
    ["assets", SCHEMAS.asset]
  ]) {
    const worn = new Set();
    for (const file of listFiles(root, folder)) {
      if (!file.endsWith(".json")) continue;
      const relative = `${folder}/${file}`;
      const value = readJson(root, relative);
      if (!value) continue;
      checkShape(relative, value, schema);
      if (system && folder === "hirelings" && !system.hasHirelings)
        fail(relative, `${system.name} has no hireling sheet, so the importer will skip this hireling.`);
      if (system && folder === "assets") {
        const kind = value.kind ?? "starship";
        if (!system.assetKinds.has(kind))
          fail(relative, `${system.name} has no shared asset kind "${kind}", so the importer will skip it.`);
      }
      if (value.portrait) {
        worn.add(value.portrait);
        if (!fs.existsSync(path.join(root, value.portrait)))
          fail(relative, `names the portrait "${value.portrait}", which the bundle does not contain.`);
      }
    }
    for (const file of listFiles(root, folder))
      if (!file.endsWith(".json") && !worn.has(`${folder}/${file}`))
        note(`${folder}/${file}`, "is not named as a portrait by anything, so nothing will import it.");
  }

  for (const file of listFiles(root, "obligations")) {
    const obligation = readJson(root, `obligations/${file}`);
    if (obligation) checkShape(`obligations/${file}`, obligation, SCHEMAS.obligation);
  }

  /* ---- tables ------------------------------------------------------------ */

  for (const file of listFiles(root, "tables")) {
    const relative = `tables/${file}`;
    const set = readJson(root, relative);
    if (!set) continue;
    if (set.formatVersion !== 1) fail(relative, 'must have "formatVersion": 1.');
    if (!Array.isArray(set.tables) || !set.tables.length) fail(relative, "must hold at least one table.");
    if (set.tags?.length) note(relative, "carries set tags, which are dropped unless the server already knows them.");
    for (const table of set.tables ?? []) {
      const named = `${relative} → ${table?.name ?? "an unnamed table"}`;
      if (!table?.name) fail(relative, "has a table with no name.");
      if (!DICE.test(table?.dice ?? "")) fail(named, `has the die "${table?.dice}", which is not one this application rolls.`);
      if (!Array.isArray(table?.columns) || !table.columns.length) fail(named, "must name its columns.");
      if (table?.tags?.length) note(named, "carries tags, which refuse the whole set unless the server knows them.");
      let previous;
      for (const row of table?.rows ?? []) {
        if (typeof row?.min !== "number" || typeof row?.max !== "number") fail(named, "has a row with no min and max.");
        else if (previous !== undefined && row.min <= previous)
          fail(named, `has rows that overlap or run backwards at "${row.label ?? row.min}".`);
        else previous = row.max;
      }
      if (!table?.rows?.length) fail(named, "has no rows.");
    }
  }

  /* ---- file contents, in the shallowest way that catches real mistakes ---- */

  const SIGNATURES = {
    ".png": (bytes) => bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")),
    ".jpg": (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
    ".jpeg": (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
    ".webp": (bytes) => bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP",
    ".mp3": (bytes) => bytes.subarray(0, 3).toString("ascii") === "ID3" || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)
  };

  let bytes = 0;
  for (const folder of Object.keys(FOLDERS))
    for (const file of listFiles(root, folder)) {
      const relative = `${folder}/${file}`;
      const contents = fs.readFileSync(path.join(root, relative));
      bytes += contents.length;
      const extension = path.extname(file).toLowerCase();
      const signature = SIGNATURES[extension];
      if (signature && !signature(contents)) fail(relative, `does not contain the ${extension.slice(1)} its name says it does.`);
      if (extension === ".md" && contents.includes(0)) fail(relative, "is not UTF-8 text.");
    }

  if (bytes > 2 * 1024 ** 3)
    fail(root, "is larger than the 2 GB a server takes by default. Split it into parts sharing a campaignId.");

  return { problems, notes };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const target = process.argv[2];
  const systemIndex = process.argv.indexOf("--system");
  const systemRoot = systemIndex > 0 ? process.argv[systemIndex + 1] : undefined;
  if (!target || (systemIndex > 0 && !systemRoot)) {
    console.error("Usage: node tools/check.mjs <campaign directory> [--system <system repository>]");
    process.exit(2);
  }

  const { problems: found, notes: said } = check(path.resolve(target), { systemRoot });
  for (const line of said) console.log(`note  ${line}`);
  for (const line of found) console.error(`WRONG ${line}`);
  if (found.length) {
    console.error(`\n${found.length} thing${found.length === 1 ? "" : "s"} the importer would refuse.`);
    process.exit(1);
  }
  console.log(`${target} is shaped like a campaign${systemRoot ? ` for ${path.basename(path.resolve(systemRoot))}` : ""}.`);
}
