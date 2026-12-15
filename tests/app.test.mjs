// NXI app.test.mjs: Phase 06a block message, selection rules and popup preview (ADR-0019), loaded in node:vm without a DOM.
// Fixtures use documentation ranges, example domains and well-known public infrastructure only (S6).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadNXI } from './helpers.mjs';

const load = (globals) => loadNXI(['tlds.js', 'extract.js', 'app.js'], globals);
const H = 'd41d8cd98f00b204e9800998ecf8427e';
const SAMPLE = `198.51.100.7 hit evil.example.net and 2001:db8::1; hash ${H}; also 8.8.8.8`;

test('PREAMBLE defaults to "SOC please block: " and line 1 drops the trailing space', () => {
  const { app } = load();
  assert.equal(app.PREAMBLE, 'SOC please block: ');
  assert.equal(app.preambleLine(app.PREAMBLE), 'SOC please block:');
  assert.equal(app.preambleLine('   '), '');
  assert.equal(app.preambleLine(undefined), '');
});

test('blockMessage: 0, 1 and 3 IOCs, newline-separated, no trailing newline', () => {
  const NXI = load();
  const { blockMessage, PREAMBLE } = NXI.app;
  const r = NXI.extract.extract(SAMPLE);
  assert.equal(blockMessage(PREAMBLE, [], 'raw'), 'SOC please block:');
  assert.equal(blockMessage(PREAMBLE, [r.ips[0]], 'raw'), 'SOC please block:\n198.51.100.7');
  const three = [r.ips[0], r.domains[0], r.hashes[0]];
  const msg = blockMessage(PREAMBLE, three, 'raw');
  assert.equal(msg, `SOC please block:\n198.51.100.7\nevil.example.net\n${H}`);
  assert.ok(!msg.endsWith('\n'));
  assert.ok(!msg.includes('\r'));
});

test('blockMessage: defanged mode defangs IPv4, domains and IPv6; hashes unchanged', () => {
  const NXI = load();
  const r = NXI.extract.extract(SAMPLE);
  const v6 = r.ips.find((i) => i.type === 'ipv6');
  const msg = NXI.app.blockMessage('SOC please block: ', [r.ips[0], r.domains[0], v6, r.hashes[0]], 'defanged');
  const lines = msg.split('\n');
  assert.equal(lines[1], '198.51.100[.]7');
  assert.equal(lines[2], 'evil.example[.]net');
  assert.equal(lines[3], NXI.extract.defang(v6));
  assert.match(lines[3], /\[:\]/);
  assert.equal(lines[4], H);
});

test('blockMessage: empty or whitespace-only preamble gives IOC lines only', () => {
  const NXI = load();
  const r = NXI.extract.extract(SAMPLE);
  for (const p of ['', '  \t ']) {
    assert.equal(NXI.app.blockMessage(p, [r.ips[0], r.domains[0]], 'raw'), '198.51.100.7\nevil.example.net');
    assert.equal(NXI.app.blockMessage(p, [], 'raw'), '');
  }
});

test('blockMessage is text-only: hostile-looking values come back verbatim; junk entries are skipped', () => {
  const { app } = load();
  const weird = { value: '<img src=x onerror=alert(1)>', type: 'domain' };
  assert.equal(app.blockMessage('Block <b>:', [weird, null, { value: 3 }], 'raw'), 'Block <b>:\n<img src=x onerror=alert(1)>');
});

test('blockPreview caps the popup at 20 IOC lines plus "… and N more"', () => {
  const { app } = load();
  const iocs = Array.from({ length: 25 }, (_, i) => ({ value: `192.0.2.${i + 1}`, type: 'ipv4' }));
  const text = app.blockPreview(app.PREAMBLE, iocs, 'raw');
  const lines = text.split('\n');
  assert.equal(app.PREVIEW_CAP, 20);
  assert.equal(lines.length, 1 + 20 + 1);
  assert.equal(lines[20], '192.0.2.20');
  assert.equal(lines[21], '… and 5 more');
  assert.equal(app.blockPreview(app.PREAMBLE, iocs.slice(0, 20), 'raw'), app.blockMessage(app.PREAMBLE, iocs.slice(0, 20), 'raw'));
  assert.equal(app.blockPreview(app.PREAMBLE, iocs, 'raw', 2).split('\n')[3], '… and 23 more');
});

test('selection lists IOCs in list order (IPs, domains, hashes), not tick order', () => {
  const NXI = load();
  const r = NXI.extract.extract(SAMPLE);
  const sel = NXI.app.createSelection();
  sel.setResult(r);
  sel.set(r.hashes[0], true);
  sel.set(r.domains[0], true);
  sel.set(r.ips[0], true);
  assert.equal(sel.count(), 3);
  assert.deepEqual([...sel.selected().map((i) => i.value)], ['198.51.100.7', 'evil.example.net', H]);
  assert.equal(sel.message('SOC please block: ', 'raw'), `SOC please block:\n198.51.100.7\nevil.example.net\n${H}`);
  sel.set(r.domains[0], false);
  assert.equal(sel.count(), 2);
  assert.ok(!sel.has(r.domains[0]));
});

test('re-extraction keeps surviving selections and drops vanished ones', () => {
  const NXI = load();
  const sel = NXI.app.createSelection();
  const first = NXI.extract.extract(SAMPLE);
  sel.setResult(first);
  sel.set(first.ips[0], true);          // 198.51.100.7
  sel.set(first.domains[0], true);      // evil.example.net
  const second = NXI.extract.extract('EVIL.EXAMPLE.NET and 203.0.113.9'); // 198.51.100.7 removed; domain in other case
  sel.setResult(second);
  assert.deepEqual([...sel.selected().map((i) => i.value.toLowerCase())], ['evil.example.net']);
  assert.equal(sel.count(), 1);
  sel.setResult(first); // the dropped IP does not come back
  assert.deepEqual([...sel.selected().map((i) => i.value)], ['evil.example.net']);
});

test('selection is in memory only: nothing touches a stubbed localStorage', () => {
  const calls = [];
  const localStorage = new Proxy({}, { get: (_, k) => (...a) => { calls.push([k, ...a]); return null; } });
  const NXI = load({ localStorage });
  const r = NXI.extract.extract(SAMPLE);
  const sel = NXI.app.createSelection();
  sel.setResult(r);
  sel.set(r.ips[0], true);
  sel.message(NXI.app.PREAMBLE, 'defanged');
  sel.preview(NXI.app.PREAMBLE, 'raw', 20);
  assert.deepEqual(calls, []);
});

test('selections on items past the first page are kept (paging renders them ticked)', () => {
  const NXI = load();
  const text = Array.from({ length: 1200 }, (_, i) => `10.${(i >> 8) & 255}.${i & 255}.1`).join('\n') + '\n198.51.100.7';
  const r = NXI.extract.extract(text);
  const sel = NXI.app.createSelection();
  sel.setResult(r);
  const late = r.ips[r.ips.length - 1];
  assert.ok(r.ips.indexOf(late) >= NXI.app.PAGE);
  sel.set(late, true);
  sel.setResult(NXI.extract.extract(text)); // same paste re-extracted
  assert.ok(sel.has(late));
  assert.equal(sel.count(), 1);
});
