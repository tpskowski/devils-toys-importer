import fs from "node:fs";
import path from "node:path";
import { check } from "./check.mjs";
import { filesUnder, zip } from "./zip.mjs";

/**
 * A campaign directory, zipped into the file a GM imports.
 *
 * The checker runs first and a refusal stops the build, because a bundle that
 * cannot import is worse than no bundle: it arrives, it is rejected, and
 * whoever received it has to work out whose fault that is.
 */

const target = process.argv[2];
if (!target) {
  console.error(
    "Usage: node tools/build.mjs <campaign directory> [--system <system repository>] [--out <directory>]"
  );
  process.exit(2);
}

const root = path.resolve(target);
const outIndex = process.argv.indexOf("--out");
const outDirectory = path.resolve(outIndex > 0 ? process.argv[outIndex + 1] : "dist");

const systemIndex = process.argv.indexOf("--system");
const systemRoot = systemIndex > 0 ? process.argv[systemIndex + 1] : undefined;
if (systemIndex > 0 && !systemRoot) {
  console.error("--system needs a system repository path.");
  process.exit(2);
}

const preparedFiles = new Map();
const { problems, notes } = check(root, { systemRoot, preparedFiles });
for (const line of notes) console.log(`note  ${line}`);
if (problems.length) {
  for (const line of problems) console.error(`WRONG ${line}`);
  console.error(`\nNot building: ${problems.length} thing${problems.length === 1 ? "" : "s"} the importer would refuse.`);
  process.exit(1);
}

const files = filesUnder(root);
for (const [relative, content] of preparedFiles) files.set(relative, content);
if (!files.size) {
  console.error(`${target} holds no files.`);
  process.exit(1);
}

/** The manifest names the file, so a GM can tell two campaigns apart in a folder. */
let name = path.basename(root);
try {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
  if (manifest.campaignId) name = manifest.campaignId;
} catch {
  // A campaign with no manifest is named after its directory, which is exactly
  // what the importer will then call it.
}

fs.mkdirSync(outDirectory, { recursive: true });
const out = path.join(outDirectory, `${name}.devilcampaign.zip`);
const archive = zip(files);
fs.writeFileSync(out, archive);

const kb = (bytes) => (bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
console.log(`${out} — ${files.size} files, ${kb(archive.length)}`);
