import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

/**
 * A zip writer, in about eighty lines and with no dependencies.
 *
 * This repository is meant to be cloned and run with nothing but Node — an
 * author following AGENTS.md should not have to `npm install` before they can
 * hand a GM a file. The format is old and small enough that writing it is
 * cheaper than depending on something that writes it.
 *
 * Already-compressed bytes are stored rather than deflated, which is what the
 * application's own exporter does: deflating a PNG spends the CPU of the whole
 * build to save nothing.
 */

const STORED = new Set([".png", ".jpg", ".jpeg", ".webp", ".mp3"]);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    table[index] = value >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * DOS date and time, which is what a zip records. Everything here is written
 * with the same timestamp so that building the same campaign twice produces the
 * same bytes — a build you cannot diff is a build you cannot trust.
 */
const DOS_TIME = 0;
const DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;

/** `files` is a Map of path inside the archive to Buffer. */
export function zip(files) {
  const locals = [];
  const central = [];
  let offset = 0;

  for (const [name, contents] of files) {
    const stored = STORED.has(path.extname(name).toLowerCase());
    const body = stored ? contents : zlib.deflateRawSync(contents, { level: 9 });
    const nameBytes = Buffer.from(name, "utf8");

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(stored ? 0 : 8, 8);
    local.writeUInt16LE(DOS_TIME, 10);
    local.writeUInt16LE(DOS_DATE, 12);
    local.writeUInt32LE(crc32(contents), 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(contents.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    locals.push(local, nameBytes, body);

    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4); // version made by
    entry.writeUInt16LE(20, 6); // version needed
    entry.writeUInt16LE(0x0800, 8);
    entry.writeUInt16LE(stored ? 0 : 8, 10);
    entry.writeUInt16LE(DOS_TIME, 12);
    entry.writeUInt16LE(DOS_DATE, 14);
    entry.writeUInt32LE(crc32(contents), 16);
    entry.writeUInt32LE(body.length, 20);
    entry.writeUInt32LE(contents.length, 24);
    entry.writeUInt16LE(nameBytes.length, 28);
    entry.writeUInt32LE(offset, 42);
    central.push(entry, nameBytes);

    offset += local.length + nameBytes.length + body.length;
  }

  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.size, 8);
  end.writeUInt16LE(files.size, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);

  return Buffer.concat([...locals, directory, end]);
}

/** Every file under a directory, as archive paths with forward slashes. */
export function filesUnder(root) {
  const found = new Map();
  const walk = (directory, prefix) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(directory, entry.name);
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(full, relative);
      else if (entry.name !== ".gitkeep") found.set(relative, fs.readFileSync(full));
    }
  };
  walk(root, "");
  return found;
}
