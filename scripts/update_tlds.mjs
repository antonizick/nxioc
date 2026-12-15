// NXI update_tlds.mjs: regenerate src/tlds.js from the IANA root-zone TLD list (dev-time network only).
// Usage: node scripts/update_tlds.mjs [--check]. --check exits 1 if the committed file differs from a fresh fetch.
import { readFileSync, writeFileSync } from 'node:fs';

const SOURCE = 'https://data.iana.org/TLD/tlds-alpha-by-domain.txt';
const target = new URL('../src/tlds.js', import.meta.url);
const check = process.argv.includes('--check');

function render(text) {
  const lines = text.split(/\r?\n/);
  const header = lines.find((l) => l.startsWith('#')) || '# (no version line)';
  const tlds = lines
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => l.trim().toLowerCase())
    .filter((l) => /^(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/.test(l));
  if (tlds.length < 1000) throw new Error(`suspiciously short TLD list (${tlds.length} entries)`);
  const rows = [];
  for (let i = 0; i < tlds.length; i += 12) rows.push('    ' + tlds.slice(i, i + 12).map((t) => `'${t}'`).join(', ') + ',');
  return [
    '// NXI tlds.js: GENERATED IANA TLD snapshot (scripts/update_tlds.mjs); data only, do not edit by hand.',
    `// Source: ${SOURCE} ${header.replace(/^#\s*/, '').replace(/[^\x20-\x7e]/g, '')}; ${tlds.length} TLDs (IDNs as punycode).`,
    '(function (root) {',
    "  'use strict';",
    '  const NXI = (root.NXI = root.NXI || {});',
    '  NXI.TLDS = new Set([',
    ...rows,
    '  ]);',
    '})(globalThis);',
    '',
  ].join('\n');
}

const res = await fetch(SOURCE, { redirect: 'follow' });
if (!res.ok) { console.error(`fetch failed: HTTP ${res.status}`); process.exit(2); }
const fresh = render(await res.text());

if (check) {
  let current = '';
  try { current = readFileSync(target, 'utf8'); } catch { /* missing counts as stale */ }
  if (current === fresh) { console.log('ok   src/tlds.js matches the current IANA list'); process.exit(0); }
  console.log('FAIL src/tlds.js differs from the current IANA list; run node scripts/update_tlds.mjs');
  process.exit(1);
}
writeFileSync(target, fresh);
console.log(`wrote src/tlds.js (${fresh.split('\n')[1].replace(/^\/\/ /, '')})`);
