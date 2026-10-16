import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

/**
 * The placeholder art the example campaign ships.
 *
 * A campaign whose maps are missing is not a working example, and art that can
 * be redistributed is not something this repository has. So these are real PNGs
 * — the right bytes, the right signature, openable in anything — that happen to
 * be a flat colour with a border. Replace them with your own; nothing else in
 * the example changes when you do.
 *
 * Run: node tools/placeholder-art.mjs
 */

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

function chunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 0);
  return Buffer.concat([head, data, crc]);
}

/** A flat rectangle with a lighter border, which is enough to tell two maps apart. */
function png(width, height, [red, green, blue]) {
  const rows = [];
  for (let y = 0; y < height; y += 1) {
    const row = Buffer.alloc(1 + width * 3);
    for (let x = 0; x < width; x += 1) {
      const edge = x < 6 || y < 6 || x >= width - 6 || y >= height - 6;
      const shade = edge ? 1.6 : 1;
      row[1 + x * 3] = Math.min(255, Math.round(red * shade));
      row[2 + x * 3] = Math.min(255, Math.round(green * shade));
      row[3 + x * 3] = Math.min(255, Math.round(blue * shade));
    }
    rows.push(row);
  }

  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // truecolour
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk("IHDR", header),
    chunk("IDAT", zlib.deflateSync(Buffer.concat(rows), { level: 9 })),
    chunk("IEND", Buffer.alloc(0))
  ]);
}

/**
 * A second of silence, as MPEG-1 Layer III frames at 128 kbit/s and 44.1 kHz.
 *
 * Enough to be a real file that a player will open and this application will
 * accept — and short enough that nobody mistakes it for music. Replace it.
 */
function silentMp3(seconds = 1) {
  const frame = Buffer.alloc(417);
  frame[0] = 0xff;
  frame[1] = 0xfb; // MPEG-1 Layer III, no CRC
  frame[2] = 0x90; // 128 kbit/s, 44.1 kHz
  frame[3] = 0xc0; // mono
  return Buffer.concat(Array.from({ length: Math.round(38 * seconds) }, () => frame));
}

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const campaign = path.join(here, "..", "campaigns", "sample-vaults-under-vane");

const art = [
  ["maps/the-keep.png", png(320, 240, [58, 48, 42])],
  ["maps/under-halls.png", png(320, 240, [34, 38, 48])],
  ["maps/the-cistern.png", png(320, 240, [30, 46, 44])],
  ["scenes/the-black-gate.png", png(320, 180, [22, 20, 26])],
  ["references/heraldry-of-vane.png", png(200, 200, [70, 40, 40])],
  ["hirelings/brann.png", png(160, 160, [52, 44, 36])],
  ["audio/a-dirge-for-the-vaults.mp3", silentMp3()]
];

for (const [relative, bytes] of art) {
  const file = path.join(campaign, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, bytes);
  console.log(`${relative} — ${bytes.length} bytes`);
}
