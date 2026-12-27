import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { DIE_SIDES, SCHEMAS, shapeProblems, safeWikiPath, rowRange, validCharacterSheet } from "./campaign-schema.mjs";
import { inventoryProblems, preservePossessions } from "./dcc-inventory.mjs";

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
  characters: [".json"],
  npcs: [".json"],
  encounters: [".json"],
  items: [".json"],
  hirelings: [".png", ".jpg", ".jpeg", ".webp", ".json"],
  assets: [".png", ".jpg", ".jpeg", ".webp", ".json"],
  obligations: [".json"],
  tables: [".json"],
  wiki: [".md"]
};

const ROOT_FILES = ["manifest.json", "campaign.md", "room.json", "calendar.json"];
const THEMES = ["heroic", "digital", "used", "grim", "shinji", "production-type"];
const DICE = new RegExp(`^\\d*d(${DIE_SIDES})$`);

const problems = [];
const notes = [];
const fail = (where, message) => problems.push(`${where}: ${message}`);
const note = (where, message) => notes.push(`${where}: ${message}`);

function checkShape(where, value, schema) {
  const errors = shapeProblems(value, schema);
  for (const error of errors) fail(where, error);
  return errors.length === 0;
}

function duplicates(where, values, what) {
  const seen = new Set();
  for (const value of values) {
    if (seen.has(value)) fail(where, `names the same ${what} twice: "${value}".`);
    seen.add(value);
  }
}

function readJson(root, relative) {
  try {
    const value = JSON.parse(fs.readFileSync(path.join(root, relative), "utf8"));
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      fail(relative, "should be a JSON object.");
      return undefined;
    }
    return value;
  } catch (cause) {
    fail(relative, `is not readable JSON — ${cause.message}`);
    return undefined;
  }
}

const listFiles = (root, folder) => {
  const full = path.join(root, folder);
  if (!fs.existsSync(full) || !fs.statSync(full).isDirectory()) return [];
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

  if (marker.app !== "devils-toys-system") fail("system devilsystem.json", 'must have "app": "devils-toys-system".');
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
    characterFields: characterFields(definition),
    dccInventory: Boolean(definition.dccAdvancement?.inventory),
    listKeys,
    sideIds,
    assetKinds,
    catalogueIds,
    hasHirelings: Boolean(definition.groupPage?.hirelings),
    allowIndividualInitiative: Boolean(definition.initiative?.allowIndividualVariant)
  };
}

function characterValueIssue(kind, value) {
  const record = (entry) =>
    entry !== null && typeof entry === "object" && !Array.isArray(entry);
  switch (kind) {
    case "number":
      return value === "" || Number.isFinite(value) ? undefined : "must be a number or an empty string";
    case "text":
    case "textarea":
      return typeof value === "string" ? undefined : "must be text";
    case "checkbox":
      return typeof value === "boolean" ? undefined : "must be a boolean";
    case "list":
      return Array.isArray(value) && value.every((slot) => slot === null || typeof slot === "string")
        ? undefined : "must be an array of text slots";
    case "entries":
      // Older sheets store one text block, or a list of strings.
      return typeof value === "string" || (Array.isArray(value) && value.every((entry) =>
        typeof entry === "string" || (record(entry) &&
          (typeof entry.title === "string" || typeof entry.text === "string") &&
          [entry.title, entry.text, entry.catalogueId].every((part) => part === undefined || typeof part === "string"))))
        ? undefined : "must contain text or character entries";
    case "vices":
      return Array.isArray(value) && value.every((vice) => record(vice) && typeof vice.name === "string" &&
        [vice.triggers, vice.satisfying].every((part) => part === undefined || typeof part === "string"))
        ? undefined : "must be an array of named vices";
  }
}

// A standalone bundle can target several room profiles. Accept any declared
// representation here; the server validates the effective sheet on import.
function characterFields(definition) {
  const composition = definition.composition;
  const sheets = [definition.characterSheet, ...(composition?.bases ?? []).map((base) => base.characterSheet),
    ...(composition?.modules ?? []).map((module) => module.characterSheet),
    ...(composition?.mechanicVariants ?? []).map((variant) => variant.characterSheet)];
  const fields = new Map();
  for (const sheet of sheets.filter(Boolean)) {
    const declared = [
      ...(sheet.sections ?? []).flatMap((section) => section.fields),
      ...(sheet.fields ?? []).map(({ field }) => field),
      ...(sheet.lists ?? []).map(({ key }) => ({ key, kind: "list" }))
    ];
    for (const field of declared) {
      if (!fields.has(field.key)) fields.set(field.key, []);
      fields.get(field.key).push(field);
    }
  }
  return fields;
}

function checkInventory(where, character, relative, preparedFiles) {
  const issues = inventoryProblems(character.sheet.dccInventory);
  for (const problem of issues) fail(where, problem);
  if (issues.length) return;

  const { prepared, extra, projected } = preservePossessions(character.sheet);
  if (!validCharacterSheet(prepared) || !validCharacterSheet(projected))
    return fail(where, "sheet.dccInventory leaves insufficient room for generated fields within the 250,000-character sheet limit.");
  if (!extra.length) return;
  for (const row of extra)
    note(where, `Saving sheet.${row.name} as a legacy note in the ZIP because a backup already exists.`);
  preparedFiles?.set(relative, Buffer.from(JSON.stringify({ ...character, sheet: prepared }, null, 2) + "\n"));
}

export function check(root, { systemRoot, preparedFiles } = {}) {
  problems.length = 0;
  notes.length = 0;

  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    fail(root, "is not an existing campaign directory.");
    return { problems: [...problems], notes: [...notes] };
  }

  const system = systemRoot ? readSystemContext(path.resolve(systemRoot)) : undefined;

  /* ---- the shape of the directory --------------------------------------- */

  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) {
      fail(entry.name, "is a symbolic link; bundle files must live inside the campaign.");
      continue;
    }
    if (entry.isDirectory()) {
      if (!Object.hasOwn(FOLDERS, entry.name))
        fail(
          `${entry.name}/`,
          `is not a folder a campaign may carry. The folders are ${Object.keys(FOLDERS).join(", ")}.`
        );
      continue;
    }
    if (!ROOT_FILES.includes(entry.name))
      fail(entry.name, `is not one of the files a campaign may hold outside a folder (${ROOT_FILES.join(", ")}).`);
  }

  for (const [folder, extensions] of Object.entries(FOLDERS)) {
    const full = path.join(root, folder);
    if (!fs.existsSync(full)) continue;
    if (!fs.lstatSync(full).isDirectory()) {
      fail(folder, "must be a directory.");
      continue;
    }
    if (folder === "wiki") continue;
    for (const entry of fs.readdirSync(full, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) {
        fail(`${folder}/${entry.name}`, "is a symbolic link.");
        continue;
      }
      if (entry.isDirectory()) {
        fail(`${folder}/${entry.name}/`, "is nested; a campaign's folders hold files directly.");
        continue;
      }
      const extension = path.extname(entry.name).toLowerCase();
      if (folder === "characters" && entry.name === "index.json")
        fail("characters/index.json", "is reserved and will be ignored. Rename the character file, e.g. characters/vale.json.");
      if (entry.name !== "index.json" && !extensions.includes(extension))
        fail(`${folder}/${entry.name}`, `is not one of ${extensions.join(" ")}, which is what "${folder}" holds.`);
    }
  }

  const wikiFiles = [];
  function walkWiki(directory, prefix = "") {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      const where = `wiki/${relative}`;
      if (entry.isSymbolicLink()) {
        fail(where, "is a symbolic link.");
        continue;
      }
      if (!safeWikiPath(relative, entry.isDirectory() ? 4 : 5)) {
        fail(where, "has an unsafe or over-deep wiki path (at most four folders).");
        continue;
      }
      if (entry.isDirectory()) walkWiki(path.join(directory, entry.name), relative);
      else {
        wikiFiles.push(relative);
        if (relative !== "index.json" && path.extname(relative).toLowerCase() !== ".md")
          fail(where, "must be Markdown; only wiki/index.json may be JSON.");
      }
    }
  }
  const wikiRoot = path.join(root, "wiki");
  if (fs.existsSync(wikiRoot) && fs.lstatSync(wikiRoot).isDirectory()) walkWiki(wikiRoot);

  // Stop before reading a malformed filesystem layout, including links.
  if (problems.length) return { problems: [...problems], notes: [...notes] };

  /* ---- what is actually in the files ------------------------------------- */

  const manifest = fs.existsSync(path.join(root, "manifest.json")) ? readJson(root, "manifest.json") : undefined;
  if (manifest) {
    if (manifest.app !== "devils-toys-campaign") fail("manifest.json", 'must have "app": "devils-toys-campaign".');
    checkShape("manifest.json", manifest, SCHEMAS.manifest);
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
    if (room.dice3dTheme !== undefined && room.dice3dTheme !== "room" && !THEMES.includes(room.dice3dTheme))
      note("room.json", `names the dice theme "${room.dice3dTheme}", which will be ignored.`);
  }

  const calendar = fs.existsSync(path.join(root, "calendar.json")) ? readJson(root, "calendar.json") : undefined;
  if (calendar && checkShape("calendar.json", calendar, SCHEMAS.calendar)) {
    for (const event of calendar.events)
      checkShape(`calendar.json → ${event.name ?? "event"}`, event, SCHEMAS.calendarEvent);
    // The app normalizes the current date; these are warnings, not refusals.
    if (calendar.month >= calendar.monthNames.length) note("calendar.json", '"month" will wrap to fit monthNames.');
    if (calendar.day > calendar.daysPerMonth) note("calendar.json", '"day" will be clamped to daysPerMonth.');
    if (calendar.segment >= (calendar.segmentsPerDay ?? Math.max(1, calendar.segmentNames.length)))
      note("calendar.json", '"segment" will wrap to fit segmentsPerDay.');
  }

  /* ---- media, and the things that point at it ---------------------------- */

  const mapPaths = new Set();
  const audioPaths = new Set();
  for (const folder of ["maps", "scenes", "references", "audio"]) {
    const files = listFiles(root, folder).filter((file) => file !== "index.json");
    for (const file of files) {
      const relative = `${folder}/${file}`;
      if (folder === "maps" || folder === "scenes") mapPaths.add(relative);
      if (folder === "audio") audioPaths.add(relative);
    }

    if (!fs.existsSync(path.join(root, folder, "index.json"))) continue;
    const index = readJson(root, `${folder}/index.json`);
    if (!index) continue;
    if (!checkShape(`${folder}/index.json`, index, SCHEMAS.index)) continue;
    duplicates(
      `${folder}/index.json`,
      index.files.map((entry) => entry.file),
      "file"
    );
    for (const entry of index.files) {
      if (!checkShape(`${folder}/index.json`, entry, SCHEMAS.indexEntry)) continue;
      if (entry?.file && !files.includes(entry.file))
        fail(`${folder}/index.json`, `names "${entry.file}", which the folder does not hold.`);
    }
  }

  const npcPaths = new Set(
    listFiles(root, "npcs")
      .filter((file) => file !== "index.json" && path.extname(file).toLowerCase() === ".json")
      .map((file) => `npcs/${file}`)
  );
  const hirelingPaths = new Set(
    listFiles(root, "hirelings")
      .filter((file) => file !== "index.json" && path.extname(file).toLowerCase() === ".json")
      .map((file) => `hirelings/${file}`)
  );

  const wikiIndex = fs.existsSync(path.join(wikiRoot, "index.json")) ? readJson(root, "wiki/index.json") : undefined;
  if (wikiIndex && checkShape("wiki/index.json", wikiIndex, SCHEMAS.wikiIndex)) {
    duplicates(
      "wiki/index.json",
      (wikiIndex.files ?? []).map((entry) => entry.file),
      "file"
    );
    duplicates(
      "wiki/index.json",
      (wikiIndex.folders ?? []).map((entry) => entry.path),
      "folder"
    );
    duplicates(
      "wiki/index.json",
      (wikiIndex.files ?? []).flatMap((entry) => (entry.map ? [entry.map] : [])),
      "map binding"
    );
    for (const entry of wikiIndex.files ?? []) {
      if (!checkShape("wiki/index.json", entry, SCHEMAS.wikiFile)) continue;
      if (!safeWikiPath(entry.file, 5)) fail("wiki/index.json", `has an unsafe or over-deep file "${entry.file}".`);
      if (!wikiFiles.includes(entry.file) || path.extname(entry.file).toLowerCase() !== ".md")
        fail("wiki/index.json", `names "${entry.file}", which the wiki does not hold as Markdown.`);
      if (entry.map && (!entry.map.startsWith("maps/") || !mapPaths.has(entry.map)))
        fail("wiki/index.json", `binds "${entry.file}" to "${entry.map}", which is not a map in the bundle.`);
    }
    for (const entry of wikiIndex.folders ?? []) {
      if (!checkShape("wiki/index.json", entry, SCHEMAS.wikiFolder)) continue;
      if (!safeWikiPath(entry.path, 4)) fail("wiki/index.json", `has an unsafe or over-deep folder "${entry.path}".`);
    }
  }

  for (const file of listFiles(root, "playlists").filter((file) => file !== "index.json")) {
    const relative = `playlists/${file}`;
    const playlist = readJson(root, relative);
    if (!playlist) continue;
    if (!checkShape(relative, playlist, SCHEMAS.playlist)) continue;
    for (const track of playlist.tracks ?? [])
      if (!audioPaths.has(track)) fail(relative, `names "${track}", which the bundle does not contain.`);
  }

  for (const file of listFiles(root, "npcs").filter((file) => file !== "index.json")) {
    const relative = `npcs/${file}`;
    const npc = readJson(root, relative);
    if (!npc) continue;
    if (!checkShape(relative, npc, SCHEMAS.npc)) continue;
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

  for (const file of listFiles(root, "encounters").filter((file) => file !== "index.json")) {
    const relative = `encounters/${file}`;
    const encounter = readJson(root, relative);
    if (!encounter) continue;
    if (!checkShape(relative, encounter, SCHEMAS.encounter)) continue;
    if (encounter.map && !mapPaths.has(encounter.map))
      fail(relative, `names the map "${encounter.map}", which the bundle does not contain.`);
    if (system && encounter.individualInitiative && !system.allowIndividualInitiative)
      fail(relative, `${system.name} does not allow individual initiative, so the importer will skip this encounter.`);
    for (const side of encounter.sides ?? []) {
      if (!checkShape(relative, side, SCHEMAS.side)) continue;
      if (system && side?.side && !system.sideIds.has(side.side))
        fail(relative, `names the side "${side.side}", which ${system.name} does not declare.`);
    }
    const zones = new Set((encounter.zones ?? []).map((zone) => zone.trim()));
    for (const combatant of encounter.combatants ?? []) {
      if (!checkShape(relative, combatant, SCHEMAS.combatant)) continue;
      if (Boolean(combatant?.npc) === Boolean(combatant?.hireling))
        fail(relative, "has a combatant that is neither one NPC nor one hireling.");
      if (combatant?.npc && !npcPaths.has(combatant.npc))
        fail(relative, `names "${combatant.npc}", which the bundle does not contain.`);
      if (combatant?.hireling && !hirelingPaths.has(combatant.hireling))
        fail(relative, `names "${combatant.hireling}", which the bundle does not contain.`);
      if (combatant?.zone && !zones.has(combatant.zone.trim()))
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
    if (!checkShape("items/index.json", items, SCHEMAS.items)) continue;
    duplicates(
      "items/index.json",
      (items.added ?? []).flatMap((item) => (item.key ? [item.key] : [])),
      "item key"
    );
    for (const item of items.added ?? []) {
      if (!checkShape("items/index.json", item, SCHEMAS.item)) continue;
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

  // Even without a system checkout, a dccInventory key identifies structured
  // gear unless the campaign explicitly targets a different system.
  const targetSystem = system?.id ?? manifest?.system;
  const checkDcc = system?.dccInventory || !targetSystem || targetSystem === "*" || targetSystem === "dcc";
  for (const [folder, schema] of [
    ["characters", SCHEMAS.character],
    ["hirelings", SCHEMAS.hireling],
    ["assets", SCHEMAS.asset]
  ]) {
    const worn = new Set();
    for (const file of listFiles(root, folder)) {
      if (file === "index.json" || path.extname(file).toLowerCase() !== ".json") continue;
      const relative = `${folder}/${file}`;
      const value = readJson(root, relative);
      if (!value) continue;
      if (!checkShape(relative, value, schema)) continue;
      if (folder === "characters") {
        if (checkDcc && value.sheet?.dccInventory !== undefined) {
          const where = `${manifest?.campaignId ?? path.basename(root)} / ${relative} (${value.name})`;
          checkInventory(where, value, relative, preparedFiles);
          if (system && !system.dccInventory)
            note(where, "This system lacks dccAdvancement.inventory. Use an inventory-enabled DCC package.");
        }
        for (const [key, stored] of Object.entries(value.sheet ?? {})) {
          const fields = system?.characterFields.get(key);
          if (!fields) continue;
          const issues = fields.map((field) => characterValueIssue(field.kind, stored) ??
            (field.options && stored !== "" && !field.options.some((option) => option.value === stored)
              ? "must be one of the system's declared options" : undefined));
          if (issues.every(Boolean)) fail(relative, `sheet.${key} ${[...new Set(issues)].join(" or ")}.`);
        }
      }
      if (system && folder === "hirelings" && !system.hasHirelings)
        fail(relative, `${system.name} has no hireling sheet, so the importer will skip this hireling.`);
      if (system && folder === "assets") {
        const kind = value.kind?.trim() ?? "starship";
        if (!system.assetKinds.has(kind))
          fail(relative, `${system.name} has no shared asset kind "${kind}", so the importer will skip it.`);
      }
      if (value.portrait) {
        worn.add(value.portrait);
        if (!listFiles(root, folder).some((file) => file !== "index.json" && `${folder}/${file}` === value.portrait))
          fail(relative, `names the portrait "${value.portrait}", which the bundle does not contain.`);
      }
    }
    for (const file of listFiles(root, folder))
      if (path.extname(file).toLowerCase() !== ".json" && !worn.has(`${folder}/${file}`))
        note(`${folder}/${file}`, "is not named as a portrait by anything, so nothing will import it.");
  }

  for (const file of listFiles(root, "obligations").filter((file) => file !== "index.json")) {
    const obligation = readJson(root, `obligations/${file}`);
    if (obligation) checkShape(`obligations/${file}`, obligation, SCHEMAS.obligation);
  }

  /* ---- tables ------------------------------------------------------------ */

  for (const file of listFiles(root, "tables").filter((file) => file !== "index.json")) {
    const relative = `tables/${file}`;
    const set = readJson(root, relative);
    if (!set) continue;
    if (!checkShape(relative, set, SCHEMAS.tableSet)) continue;
    if (set.tags?.length) note(relative, "carries set tags, which are dropped unless the server already knows them.");
    const tableIds = new Set();
    for (const table of set.tables) {
      const named = `${relative} → ${table?.name ?? "an unnamed table"}`;
      if (!String(table.name ?? "").trim()) fail(relative, "has a table with no name.");
      if (
        !DICE.test(
          String(table.dice ?? "")
            .replace(/\s+/g, "")
            .toLowerCase()
        )
      )
        fail(named, `has the die "${table.dice}", which is not one this application rolls.`);
      if (table.origin || table.classification) fail(named, "custom tables cannot contain repository provenance.");
      const requestedId = String(table.id ?? "").trim();
      let id =
        requestedId ||
        String(table.name ?? "")
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "") ||
        "table";
      if (requestedId && (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || tableIds.has(id)))
        fail(named, `has an invalid or duplicate table id "${id}".`);
      if (!requestedId) {
        const base = id;
        for (let suffix = 2; tableIds.has(id); suffix += 1) id = `${base}-${suffix}`;
      }
      tableIds.add(id);
      if (
        !Array.isArray(table.columns) ||
        !table.columns.length ||
        table.columns.some((column) => !String(column).trim())
      )
        fail(named, "must name its content columns (the roll column is automatic).");
      if (table?.tags?.length) note(named, "carries tags, which refuse the whole set unless the server knows them.");
      if (!Array.isArray(table.rows)) {
        fail(named, "must have an array of rows.");
        continue;
      }
      let previous;
      for (const row of table.rows) {
        const range = rowRange(String(row?.label ?? "").trim());
        if (!range || Number(row?.min) !== range.min || Number(row?.max) !== range.max)
          fail(named, `has an invalid range for "${row?.label ?? ""}"; label, min and max must agree.`);
        else if (previous !== undefined && row.min <= previous)
          fail(named, `has rows that overlap or run backwards at "${row.label ?? row.min}".`);
        else previous = range.max;
        if (!Array.isArray(row?.cells)) fail(named, "has a row without an array of cells.");
        else if (Array.isArray(table.columns) && row.cells.length !== table.columns.length)
          note(
            named,
            `row "${row.label}" has ${row.cells.length} cells for ${table.columns.length} content columns; the app will pad or truncate them. Do not include the automatic roll column.`
          );
        if (
          typeof row?.nextTableId === "string" &&
          row.nextTableId.trim() &&
          !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.nextTableId.trim())
        )
          fail(named, `has an invalid next table id "${row.nextTableId}".`);
      }
      if (!table?.rows?.length) fail(named, "has no rows.");
    }
  }

  /* ---- file contents, in the shallowest way that catches real mistakes ---- */

  const SIGNATURES = {
    ".png": (bytes) => bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")),
    ".jpg": (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
    ".jpeg": (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
    ".webp": (bytes) =>
      bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP",
    ".mp3": (bytes) =>
      bytes.subarray(0, 3).toString("ascii") === "ID3" || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)
  };

  let bytes = 0;
  const allFiles = [
    ...ROOT_FILES.filter((file) => fs.existsSync(path.join(root, file))),
    ...Object.keys(FOLDERS).flatMap((folder) =>
      (folder === "wiki" ? wikiFiles : listFiles(root, folder)).map((file) => `${folder}/${file}`)
    )
  ];
  if (allFiles.length > 5000) fail(root, "holds more than the 5,000 files a server takes by default.");
  for (const relative of allFiles) {
    const size = fs.statSync(path.join(root, relative)).size;
    bytes += size;
    const extension = path.extname(relative).toLowerCase();
    if (relative.startsWith("wiki/") && extension === ".md" && size > 256 * 1024)
      fail(relative, "is larger than the 256 KiB a Wiki page may be.");
    const cap = extension === ".mp3" ? 50 : 60;
    if (SIGNATURES[extension] && size > cap * 1024 ** 2)
      fail(relative, `is larger than the ${cap} MB allowed for one file.`);
    // Media signatures need only the header, not a whole map in memory.
    if (SIGNATURES[extension]) {
      const descriptor = fs.openSync(path.join(root, relative), "r");
      const header = Buffer.alloc(12);
      try {
        fs.readSync(descriptor, header, 0, 12, 0);
      } finally {
        fs.closeSync(descriptor);
      }
      if (!SIGNATURES[extension](header))
        fail(relative, `does not contain the ${extension.slice(1)} its name says it does.`);
    }
    if (extension !== ".md") continue;
    const contents = fs.readFileSync(path.join(root, relative));
    try {
      new TextDecoder("utf-8", { fatal: true }).decode(contents);
      if (contents.includes(0)) throw new Error("NUL");
    } catch {
      fail(relative, "is not UTF-8 text without NUL bytes.");
    }
  }

  if (bytes > 2 * 1024 ** 3)
    fail(root, "is larger than the 2 GB a server takes by default. Split it into parts sharing a campaignId.");

  return { problems: [...problems], notes: [...notes] };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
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
  console.log(
    `${target} is shaped like a campaign${systemRoot ? ` for ${path.basename(path.resolve(systemRoot))}` : ""}.`
  );
}
