// NXI package.mjs: writes a deterministic dist/nxioc-<version>.zip (Node built-ins only) and prints its SHA-256.
// Fixed mtime, sorted entries, fixed permissions and compression level: the same tree always gives the same bytes.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';
import { createHash } from 'node:crypto';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const version = /const VERSION = '([^']+)'/.exec(readFileSync(join(root, 'src/app.js'), 'utf8'))[1];
const INCLUDE = ['index.html', 'src', 'README.md', 'LICENSE', 'NOTICE', 'THIRD_PARTY_NOTICES.md', 'samples'];
const DOS_TIME = 0;               // 00:00:00
const DOS_DATE = (46 << 9) | (1 << 5) | 1; // 2026-01-01 (fixed: reproducible, not a build time)

function walk(rel) {
  const abs = join(root, rel);
  if (statSync(abs).isDirectory()) return readdirSync(abs).flatMap((n) => walk(posix.join(rel, n)));
  return [rel];
}
const files = INCLUDE.flatMap(walk).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function crc32(buf) { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

const locals = [], centrals = [];
let offset = 0;
for (const name of files) {
  const data = readFileSync(join(root, name));
  const nameBuf = Buffer.from(name, 'utf8');
  const comp = deflateRawSync(data, { level: 9 });
  const crc = crc32(data);
  const lh = Buffer.alloc(30);
  lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(8, 8);
  lh.writeUInt16LE(DOS_TIME, 10); lh.writeUInt16LE(DOS_DATE, 12); lh.writeUInt32LE(crc, 14);
  lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(nameBuf.length, 26);
  const ch = Buffer.alloc(46);
  ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(0x031e, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8);
  ch.writeUInt16LE(8, 10); ch.writeUInt16LE(DOS_TIME, 12); ch.writeUInt16LE(DOS_DATE, 14); ch.writeUInt32LE(crc, 16);
  ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(nameBuf.length, 28);
  ch.writeUInt32LE(0o100644 << 16 >>> 0, 38); ch.writeUInt32LE(offset, 42);
  locals.push(lh, nameBuf, comp); centrals.push(ch, nameBuf);
  offset += lh.length + nameBuf.length + comp.length;
}
const cd = Buffer.concat(centrals);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
const zip = Buffer.concat([...locals, cd, end]);

mkdirSync(join(root, 'dist'), { recursive: true });
const out = join(root, 'dist', `nxioc-${version}.zip`);
writeFileSync(out, zip);
console.log(`${out}\n${files.length} files, ${zip.length} bytes\nsha256 ${createHash('sha256').update(zip).digest('hex')}`);
