/** Dependency-free checks mirroring server/src/campaign-bundles.ts and calendar.ts.
 * Optional fields stay absent: validation must not rewrite an author's bundle.
 */
const text =
  (min = 0, max = Infinity, trim = false) =>
  (value) =>
    typeof value === "string" &&
    (trim ? value.trim() : value).length >= min &&
    (trim ? value.trim() : value).length <= max;
const integer =
  (min = -Infinity, max = Infinity) =>
  (value) =>
    Number.isSafeInteger(value) && value >= min && value <= max;
const boolean = (value) => typeof value === "boolean";
const object = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const array =
  (entry, max = Infinity, min = 0) =>
  (value) =>
    Array.isArray(value) && value.length >= min && value.length <= max && value.every(entry);
const pattern = (regex) => (value) => typeof value === "string" && regex.test(value);
const shape = (fields, required = [], strict = true) => ({ fields, required, strict });
const name = (max) => text(1, max, true);
const sortOrder = integer(0, 9999);
const wikiOrder = integer(-1_000_000, 1_000_000);
const reference = text(1, 300);
const record = (entry) => (value) => object(value) && Object.values(value).every(entry);
const boundedState = (value) => object(value) && JSON.stringify(value).length <= 250_000;
const configuration = shape(
  { base: text(1), modules: array(text(1)), resolutions: record(text(1)), modes: record(text(1)) },
  ["base", "modules", "resolutions"]
);
const sheet = { name: text(0, 120, true), sortOrder, sheet: object, portrait: reference };

export const SCHEMAS = {
  manifest: shape(
    {
      app: text(),
      bundleVersion: integer(1, 4),
      campaignId: pattern(/^[a-z0-9][a-z0-9-]{0,63}$/),
      name: name(120),
      version: text(0, 40, true),
      system: pattern(/^(?:\*|[a-z][a-z0-9-]{1,31})$/),
      exportedAt: text(),
      licenses: array(text())
    },
    ["app", "bundleVersion", "campaignId", "name", "system"],
    false
  ),
  "room.json": shape({
    name: name(80),
    theme: text(),
    calendarEnabled: boolean,
    musicEnabled: boolean,
    mapNotationEnabled: boolean,
    wikiEnabled: boolean,
    characterWizardOnEntry: boolean,
    dice3dEnabled: boolean,
    dice3dTheme: text(),
    groupState: boundedState,
    systemConfiguration: (value) => shapeProblems(value, configuration).length === 0
  }),
  index: shape({ files: array(object, 5000) }, ["files"]),
  indexEntry: shape(
    {
      file: text(1),
      name: text(0, 200, true),
      artist: text(0, 200, true),
      title: text(0, 200, true),
      album: text(0, 200, true)
    },
    ["file"]
  ),
  playlist: shape({ name: name(80), sortOrder, tracks: array(text(1), 2000) }, ["name"]),
  character: shape({ name: name(80), sheet: boundedState }, ["name"]),
  npc: shape(
    {
      name: name(100),
      notes: text(0, 10000),
      spawned: boolean,
      sourceCatalogKey: pattern(/^(?:id|name):.+$/s),
      catalogKey: pattern(/^(?:id|name):.+$/s),
      statblock: (value) =>
        object(value) &&
        Object.values(value).every(
          (entry) => typeof entry === "string" || (typeof entry === "number" && Number.isFinite(entry))
        )
    },
    ["name"]
  ),
  encounter: shape(
    {
      name: name(120),
      notes: text(0, 10000),
      individualInitiative: boolean,
      map: reference,
      zones: array(name(60), 60),
      sides: array(object, 20),
      combatants: array(object, 200)
    },
    ["name"]
  ),
  combatant: shape({
    npc: reference,
    hireling: reference,
    statblockText: record(text()),
    statblockOverrides: record((value) => value === null || typeof value === "string" || Number.isFinite(value)),
    name: name(120),
    side: text(1, 40),
    zone: name(60),
    sortOrder
  }),
  side: shape({ side: text(1, 40), initiative: (value) => value === null || integer()(value) }, ["side"]),
  items: shape({ added: array(object, 2000), retired: array(text(1, 200), 2000) }),
  item: shape(
    {
      key: pattern(/^[a-z0-9][a-z0-9-]{0,80}$/),
      listKey: text(1, 80),
      requires: array(text(1)),
      name: name(120),
      spec: text(0, 200, true),
      detail: text(0, 2000, true),
      cost: text(0, 60, true),
      category: text(0, 120, true)
    },
    ["listKey", "name"]
  ),
  hireling: shape(sheet),
  asset: shape({ ...sheet, kind: name(40) }),
  obligation: shape({
    name: text(0, 120, true),
    owedTo: text(0, 120, true),
    amount: text(0, 60, true),
    details: text(0, 4000),
    sortOrder
  }),
  wikiIndex: shape({ files: array(object, 5000), folders: array(object, 5000) }),
  wikiFile: shape({ file: reference, title: name(160), sortOrder: wikiOrder, visible: boolean, map: reference }, [
    "file"
  ]),
  wikiFolder: shape({ path: reference, sortOrder: wikiOrder }, ["path"]),
  calendar: shape(
    {
      revision: integer(0, Number.MAX_SAFE_INTEGER),
      year: integer(-99999, 99999),
      month: integer(0, 99),
      day: integer(1, 400),
      segmentsPerDay: integer(1, 100),
      segment: integer(0, 99),
      daysPerWeek: integer(1, 20),
      daysPerMonth: integer(1, 400),
      dayNames: array(name(40), 20, 1),
      monthNames: array(name(40), 100, 1),
      segmentNames: array(name(40), 100),
      events: array(object, 500)
    },
    [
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
    ],
    false
  ),
  calendarEvent: shape(
    {
      id: text(1, 80),
      name: name(100),
      cadence: (value) => ["once", "holiday", "weekly", "biweekly", "monthly", "interval"].includes(value),
      day: integer(1, 400),
      month: integer(0, 99),
      startYear: integer(-99999, 99999),
      intervalDays: integer(1, 400),
      durationDays: integer(1, 400),
      hidden: boolean
    },
    ["id", "name", "cadence", "day"],
    false
  ),
  tableSet: shape(
    {
      formatVersion: (value) => value === 1,
      setName: name(80),
      tags: array(text(1, 60), 40),
      preamble: text(0, 20000),
      postamble: text(0, 20000),
      tables: array(object, 500, 1)
    },
    ["formatVersion", "tables"],
    false
  )
};

export function shapeProblems(value, schema) {
  if (!object(value)) return ["should be a JSON object."];
  const errors = [];
  if (schema.strict)
    for (const key of Object.keys(value))
      if (!Object.hasOwn(schema.fields, key))
        errors.push(`has "${key}", which this file may not carry. Allowed: ${Object.keys(schema.fields).join(", ")}.`);
  for (const key of schema.required) if (value[key] === undefined) errors.push(`is missing "${key}".`);
  for (const [key, validate] of Object.entries(schema.fields))
    if (value[key] !== undefined && !validate(value[key]))
      errors.push(`has an invalid "${key}" value (type, length, range, or format).`);
  return errors;
}

/** Same portable path component rule as server/src/wiki-paths.ts. */
export function safeWikiPath(value, maxParts) {
  if (typeof value !== "string") return false;
  const parts = value.split("/");
  return (
    parts.length <= maxParts &&
    parts.every(
      (part) =>
        part &&
        part !== "." &&
        part !== ".." &&
        !/[\u0000-\u001f\u007f\\/:*?"<>|]/.test(part) &&
        !/[. ]$/.test(part) &&
        !/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i.test(part.split(".")[0])
    )
  );
}

/** The app accepts annotated, reversed and open-ended labels too. */
export function rowRange(label) {
  if (typeof label !== "string") return undefined;
  const cleaned = label.trim().replace(/\s+/g, " ");
  const match =
    /^(\d{1,3})\s*(?:[-–—]\s*(\d{1,3}))?([+-])?$/.exec(cleaned) ??
    /^(\d{1,3})\s*(?:[-–—]\s*(\d{1,3}))?([+-])?\b/.exec(cleaned);
  if (!match) return undefined;
  const min = Number(match[1]);
  if (match[3] === "-") return { min: -1000, max: min };
  if (match[3] === "+") return { min, max: 1000 };
  const max = match[2] === undefined ? min : Number(match[2]);
  return { min: Math.min(min, max), max: Math.max(min, max) };
}
