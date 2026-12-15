// NXI smoke_lookup.mjs: run the real lookup pipeline from Node (global fetch) and print the normalised sections.
// Needs network, so it is not part of CI. Usage: node scripts/smoke_lookup.mjs 8.8.8.8 example.com <sha256> ...
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const src = new URL('../src/', import.meta.url);
// rdap.org's front end answers 403 to Node's default User-Agent ("node"); browsers send their own, so only the
// smoke script sets a neutral one. src/lookup.js never sets headers.
const smokeFetch = (url, init) => fetch(url, { ...init, headers: { 'user-agent': 'nxi-smoke/1.0' } });
const context = vm.createContext({ fetch: smokeFetch, AbortController, setTimeout, clearTimeout, URL });
context.globalThis = context;
for (const f of ['tlds.js', 'extract.js', 'links.js', 'lookup.js']) {
  vm.runInContext(readFileSync(new URL(f, src), 'utf8'), context, { filename: `src/${f}` });
}
const NXI = context.NXI;
const values = process.argv.slice(2);
if (values.length === 0) { process.stderr.write('usage: node scripts/smoke_lookup.mjs <ioc> [<ioc> ...]\n'); process.exit(2); }

for (const value of values) {
  const found = NXI.extract.extract(value);
  const ioc = [...found.ips, ...found.domains, ...found.hashes][0];
  if (!ioc) { process.stdout.write(`${value}: not an IOC\n`); continue; }
  const t0 = Date.now();
  const entry = await new Promise((resolve) => {
    NXI.lookup.run(ioc, (e) => { if (e.status === 'done') resolve(e); });
  });
  const out = {
    value: ioc.value, type: ioc.type, ms: Date.now() - t0, skipped: entry.skipped,
    sources: entry.sources, sections: entry.sections,
    indicators: NXI.lookup.indicators(entry.sections),
    links: { vt: NXI.links.vt(ioc), ipinfo: NXI.links.ipinfo(ioc) },
  };
  process.stdout.write(JSON.stringify(out, null, 2) + '\n');
}
process.stdout.write(`stats ${JSON.stringify(NXI.lookup._stats())}\n`);
