// NXI contrast.mjs: numeric WCAG contrast check for the theme colour pairs in src/styles.css (Nx theme ADR-0013; card ADR-0016; selection ADR-0019; added rows ADR-0020; row buttons ADR-0026).
// Reads the [data-theme] custom properties and prints ratio per pair; exit 1 if any is below AA.
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const block = (sel) => {
  const m = css.match(new RegExp(sel.replace(/[[\]]/g, '\\$&') + '\\s*\\{([^}]*)\\}'));
  const vars = {};
  for (const [, k, v] of m[1].matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)) vars[k] = v;
  return vars;
};
// [foreground, background, minimum]. Text 4.5:1; focus ring and non-text accents 3:1 (WCAG 1.4.11).
const pairs = [
  ['text', 'bg', 4.5], ['text', 'panel', 4.5], ['text', 'accent-soft', 4.5],
  ['muted', 'bg', 4.5], ['muted', 'panel', 4.5], ['muted', 'accent-soft', 4.5],
  ['accent', 'bg', 4.5], ['accent', 'panel', 4.5], ['on-accent', 'accent', 4.5],
  ['accent', 'accent-soft', 3],
  // Phase 05 card: indicators level word and bar on the card panel; launch-button labels on the brand colours.
  // The launch labels are 1.2rem bold (19.2 px >= 18.66 px bold = WCAG "large text"), so their AA minimum is 3:1.
  ['ind-gray', 'panel', 4.5], ['ind-amber', 'panel', 4.5], ['ind-red', 'panel', 4.5],
  ['vt-fg', 'vt-bg', 4.5], ['ipinfo-fg', 'ipinfo-bg', 3], ['abuseipdb-fg', 'abuseipdb-bg', 4.5],
  // Phase 06a: selected IOC rows (value, marker, accent bar). The preamble pane and popup reuse text/muted/accent on --panel (above).
  ['text', 'selected', 4.5], ['muted', 'selected', 4.5],
  ['selected-border', 'selected', 3], ['selected-border', 'panel', 3],
  // Phase 06b: rows added from a card (ADR-0020): violet value/marker/bar on its own fill, the hovered row, the selected
  // fill and the card panel (Add button); the row's muted chip, marker and ✕ on the added fill.
  ['added', 'added-soft', 4.5], ['added', 'accent-soft', 4.5], ['added', 'selected', 4.5], ['added', 'panel', 4.5],
  ['added', 'bg', 4.5], ['muted', 'added-soft', 4.5], ['text', 'added-soft', 4.5],
  // Phase 08c: row research buttons (ADR-0026): the label (--text, transparent fill) on every row fill, AA; the neutral
  // --muted border is the button's boundary, 3:1 (WCAG 1.4.11) on the same fills. The hover border is --text.
  ['text', 'panel', 4.5], ['text', 'accent-soft', 4.5], ['text', 'selected', 4.5], ['text', 'added-soft', 4.5],
  ['muted', 'panel', 3], ['muted', 'accent-soft', 3], ['muted', 'selected', 3], ['muted', 'added-soft', 3],
];
// Report only (never fails): the brand identity stripes on the row fills. They are decoration beside the labelled,
// bordered button, not its boundary (ADR-0026 addendum), so the numbers are printed for the record.
const info = ['vt-bg', 'ipinfo-bg', 'abuseipdb-bg'].flatMap((f) => ['panel', 'accent-soft', 'selected', 'added-soft'].map((b) => [f, b]));
let bad = 0;
for (const sel of [':root[data-theme="dark"]', ':root[data-theme="light"]']) {
  const v = block(sel);
  for (const [f, b, min] of pairs) {
    if (!v[f] || !v[b]) { bad++; console.log(`FAIL ${sel} missing --${f} or --${b}`); continue; }
    const r = ratio(v[f], v[b]);
    if (r < min) bad++;
    console.log(`${r < min ? 'FAIL' : 'ok  '} ${sel.match(/"(\w+)"/)[1]} ${f} ${v[f]} on ${b} ${v[b]} = ${r.toFixed(2)}:1 (min ${min})`);
  }
  for (const [f, b] of info) console.log(`info ${sel.match(/"(\w+)"/)[1]} ${f} ${v[f]} on ${b} ${v[b]} = ${ratio(v[f], v[b]).toFixed(2)}:1 (row stripe, report only)`);
}
process.exit(bad ? 1 : 0);
