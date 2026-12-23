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

// ---------------------------------------------------------------- Phase 06b: IOCs added from a card (ADR-0020)
const ORIGIN = { from: '8.8.8.8', field: 'Hostnames' };

test('classify and key: standalone values classified like extraction, with the same dedupe keys', () => {
  const NXI = load();
  const X = NXI.extract;
  assert.deepEqual({ ...X.classify(' 8.8.8.8 ') }, { value: '8.8.8.8', type: 'ipv4' });
  assert.deepEqual({ ...X.classify('10.1.2.3') }, { value: '10.1.2.3', type: 'ipv4', reserved: 'private (RFC 1918)' });
  assert.deepEqual({ ...X.classify('2001:DB8::1') }, { value: '2001:db8::1', type: 'ipv6', reserved: 'documentation' });
  assert.deepEqual({ ...X.classify('DNS.Google.') }, { value: 'dns.google', type: 'domain' });
  for (const bad of ['not a host', 'foo.invalidtld', '<img src=x onerror=alert(1)>.example.com', '', '   ', `${'a'.repeat(300)}.com`,
    `${'a'.repeat(64)}.example.com`, 'example..com', null, 42, '8.8.8.8:53', 'http://example.com']) {
    assert.equal(X.classify(bad), null, String(bad));
  }
  // Every extracted IOC's key equals the key of its own value classified standalone.
  const r = X.extract(`${SAMPLE} 2001:DB8:0:0:0:0:0:1 Evil.Example.NET`);
  for (const g of ['ips', 'domains', 'hashes']) for (const ioc of r[g]) assert.equal(X.key(X.classify(ioc.value)), X.key(ioc));
  assert.equal(X.key(X.classify('2001:db8:0:0:0:0:0:1')), X.key(X.classify('2001:db8::1')));
  assert.equal(X.key({ value: 'x', type: 'nope' }), null);
});

test('added store: classifies, rejects invalid values, skips duplicates against the extraction and earlier adds', () => {
  const NXI = load();
  const store = NXI.app.createAdded();
  store.merge(NXI.extract.extract(SAMPLE)); // 198.51.100.7, 2001:db8::1, 8.8.8.8, evil.example.net, hash
  const res = store.add(['DNS.google', 'indus.capgemini.com', 'not a host', 'foo.invalidtld', '<img src=x onerror=alert(1)>.example.com',
    '', 'x'.repeat(300), 'EVIL.example.net', '2001:DB8:0:0:0:0:0:1', '8.8.8.8', 'dns.google', '10.1.2.3', '2001:db8::2'], ORIGIN);
  assert.deepEqual(Array.from(res.added, (i) => i.value), ['dns.google', 'indus.capgemini.com', '10.1.2.3', '2001:db8::2']);
  assert.deepEqual({ ...res.skipped }, { duplicate: 4, invalid: 5 });
  assert.equal(res.added[2].reserved, 'private (RFC 1918)');
  assert.deepEqual({ ...res.added[0].added }, { from: '8.8.8.8', field: 'Hostnames' });
  assert.equal(store.count(), 4);
  assert.deepEqual(Array.from(store.list(), (i) => i.value), ['dns.google', 'indus.capgemini.com', '10.1.2.3', '2001:db8::2']);
  // a second add of the same values is a no-op
  const again = store.add(['dns.google', '2001:0db8::2'], ORIGIN);
  assert.equal(again.added.length, 0);
  assert.equal(again.skipped.duplicate, 2);
  // has(): extracted or added; isAdded(): added only
  assert.ok(store.has('Evil.Example.Net') && store.has('dns.google') && store.has('2001:db8:0::2'));
  assert.ok(!store.has('example.org') && !store.has('junk'));
  assert.ok(store.isAdded('dns.google') && !store.isAdded('evil.example.net'));
  // remove and clear
  assert.ok(store.remove('DNS.GOOGLE'));
  assert.ok(!store.remove('dns.google'));
  assert.equal(store.count(), 3);
  store.clear();
  assert.equal(store.count(), 0);
  assert.ok(!store.has('indus.capgemini.com'));
});

test('added store: merge puts added rows after the extracted rows of their group, without mutating its input', () => {
  const NXI = load();
  const store = NXI.app.createAdded();
  const r = NXI.extract.extract(SAMPLE);
  const before = JSON.stringify(r);
  store.merge(r);
  store.add(['104.20.23.154', 'dns.google', '172.66.147.243'], { from: 'example.com', field: 'A records' });
  const m = store.merge(r);
  assert.equal(JSON.stringify(r), before);
  assert.notEqual(m.ips, r.ips);
  assert.deepEqual(Array.from(m.ips, (i) => i.value), [...Array.from(r.ips, (i) => i.value), '104.20.23.154', '172.66.147.243']);
  assert.deepEqual(Array.from(m.domains, (i) => i.value), ['evil.example.net', 'dns.google']);
  assert.deepEqual(Array.from(m.hashes, (i) => i.value), [H]);
  assert.equal(m.total, r.total + 3);
  assert.equal(m.added, 3);
  assert.equal(m.truncated, false);
  assert.equal(m.domains[1].added.from, 'example.com');
});

test('added store: extracted wins: a value the memo now contains is dropped from the store', () => {
  const NXI = load();
  const store = NXI.app.createAdded();
  store.merge(NXI.extract.extract(SAMPLE));
  store.add(['dns.google', '2001:db8::2'], ORIGIN);
  const m = store.merge(NXI.extract.extract(`${SAMPLE} DNS.GOOGLE 2001:db8:0:0:0:0:0:2`));
  assert.equal(m.domains.filter((i) => i.value === 'dns.google').length, 1);
  assert.ok(!m.domains.find((i) => i.value === 'dns.google').added);
  assert.equal(m.ips.filter((i) => i.value.startsWith('2001:db8:0') || i.value === '2001:db8::2').length, 1);
  assert.equal(store.count(), 0);
  // memo loses it again: it is gone (dropped, not hidden)
  assert.equal(store.merge(NXI.extract.extract(SAMPLE)).domains.length, 1);
});

test('added IOCs: selectable, listed in list order in the block message, kept by setResult, dropped when removed', () => {
  const NXI = load();
  const store = NXI.app.createAdded();
  const r = NXI.extract.extract(SAMPLE);
  store.merge(r);
  store.add(['dns.google', '192.0.2.10'], ORIGIN);
  const sel = NXI.app.createSelection();
  let m = store.merge(r);
  sel.setResult(m);
  const dns = m.domains.find((i) => i.value === 'dns.google');
  const ip = m.ips.find((i) => i.value === '192.0.2.10');
  sel.set(dns, true);
  sel.set(r.domains[0], true);
  sel.set(ip, true);
  sel.set(r.ips[0], true);
  assert.equal(sel.message(NXI.app.PREAMBLE, 'raw'), 'SOC please block:\n198.51.100.7\n192.0.2.10\nevil.example.net\ndns.google');
  m = store.merge(NXI.extract.extract(`${SAMPLE} extra words`)); // memo edit
  sel.setResult(m);
  assert.equal(sel.count(), 4);
  store.remove('dns.google');
  sel.setResult(store.merge(r));
  assert.deepEqual(Array.from(sel.selected(), (i) => i.value), ['198.51.100.7', '192.0.2.10', 'evil.example.net']);
});

test('Copy all includes added rows in list order, defanged correctly', () => {
  const NXI = load();
  const store = NXI.app.createAdded();
  const r = NXI.extract.extract('198.51.100.7 evil.example.net');
  store.merge(r);
  store.add(['dns.google', '2001:db8::2', '192.0.2.10'], ORIGIN);
  const m = store.merge(r);
  assert.equal(NXI.extract.format(m, 'raw'), '198.51.100.7\n2001:db8::2\n192.0.2.10\nevil.example.net\ndns.google');
  assert.equal(NXI.extract.format(m, 'defanged'), '198.51.100[.]7\n2001:db8:[:]2\n192.0.2[.]10\nevil.example[.]net\ndns[.]google');
});

test('added store is in memory only: nothing touches a stubbed localStorage', () => {
  const calls = [];
  const localStorage = new Proxy({}, { get: (_, k) => (...a) => { calls.push([k, ...a]); return null; } });
  const NXI = load({ localStorage });
  const store = NXI.app.createAdded();
  store.merge(NXI.extract.extract(SAMPLE));
  store.add(['dns.google'], ORIGIN);
  store.merge(NXI.extract.extract(SAMPLE));
  store.remove('dns.google');
  assert.deepEqual(calls, []);
});

// ---------------------------------------------------------------- Phase 08c: research buttons on every row (ADR-0026)
// A minimal DOM: enough for makeRow (createElement, appendChild, attributes, closest).
function miniDom() {
  function Node(tag) {
    this.tagName = tag.toUpperCase(); this.children = []; this.parentNode = null; this.attrs = {};
    this.className = ''; this.textContent = ''; this.classList = { toggle() {} };
  }
  Node.prototype.appendChild = function (c) { c.parentNode = this; this.children.push(c); return c; };
  Node.prototype.setAttribute = function (k, v) { this.attrs[k] = String(v); };
  Node.prototype.getAttribute = function (k) { return k in this.attrs ? this.attrs[k] : null; };
  Node.prototype.closest = function (sel) {
    const cls = sel.replace(/^\./, '');
    for (let n = this; n; n = n.parentNode) if ((' ' + n.className + ' ').includes(' ' + cls + ' ')) return n;
    return null;
  };
  return { createElement: (tag) => new Node(tag) };
}
const loadDom = () => loadNXI(['tlds.js', 'extract.js', 'links.js', 'app.js'], { document: miniDom() });
const last = (li) => li.children[li.children.length - 1];

test('makeRow: the launch group is the last item, in footer order, with raw hrefs in both modes', () => {
  const NXI = loadDom();
  const ip = NXI.extract.extract('8.8.8.8').ips[0];
  for (const mode of ['raw', 'defanged']) {
    const li = NXI.app.makeRow(ip, mode, false);
    assert.equal(li.nxiValue.textContent, mode === 'raw' ? '8.8.8.8' : '8.8.8[.]8');
    const group = last(li);
    assert.equal(group.className, 'row-launch');
    assert.deepEqual(group.children.map((a) => a.textContent), ['VT', 'IPinfo', 'AbuseIPDB']);
    assert.deepEqual(group.children.map((a) => a.href), [...NXI.links.all(ip)].map((l) => l.href));
    assert.equal(group.children[0].href, 'https://www.virustotal.com/gui/ip-address/8.8.8.8');
    for (const a of group.children) {
      assert.equal(a.tagName, 'A');
      assert.equal(a.target, '_blank');
      assert.equal(a.rel, 'noopener noreferrer');
      assert.equal(a.tabIndex, -1);
      assert.match(a.getAttribute('aria-label'), /^Open 8\.8\.8\.8 on (VirusTotal|IPinfo|AbuseIPDB) \(new tab\)$/);
      assert.equal(a.title, a.getAttribute('aria-label'));
    }
    assert.equal(group.children[0].className, 'row-launch-btn row-launch-vt');
  }
});

test('makeRow: domain, hash and CIDR rows carry their type\'s set; an unverified CIDR has no group', () => {
  const NXI = loadDom();
  const r = NXI.extract.extract(`evil.example.net ${H} 198.51.100.0/24 192.0.2.0/28`);
  const labels = (ioc) => { const g = last(NXI.app.makeRow(ioc, 'raw', false)); return g.className === 'row-launch' ? g.children.map((a) => a.textContent) : null; };
  assert.deepEqual(labels(r.domains[0]), ['VT', 'AbuseIPDB']);
  assert.deepEqual(labels(r.hashes[0]), ['VT']);
  assert.deepEqual(labels(r.cidrs.find((c) => c.value.endsWith('/24'))), ['IPinfo', 'AbuseIPDB']);
  assert.deepEqual(labels(r.cidrs.find((c) => c.value.endsWith('/28'))), ['AbuseIPDB']);
  assert.equal(labels({ type: 'cidr', value: '10.0.0.0/12' }), null);
});

test('makeRow: on an added row the ✕ comes just before the launch group', () => {
  const NXI = loadDom();
  const ioc = { type: 'domain', value: 'dns.google', added: { from: '8.8.8.8', field: 'Hostnames', source: 'Shodan InternetDB' } };
  const li = NXI.app.makeRow(ioc, 'raw', true);
  const n = li.children.length;
  assert.equal(li.children[n - 2].className, 'added-remove');
  assert.equal(li.children[n - 1].className, 'row-launch');
});

test('isLaunchClick: true inside the group (button or its text), false elsewhere in the row', () => {
  const NXI = loadDom();
  const li = NXI.app.makeRow(NXI.extract.extract('8.8.8.8').ips[0], 'raw', false);
  const group = last(li);
  assert.equal(NXI.app.isLaunchClick(group.children[1]), true);
  assert.equal(NXI.app.isLaunchClick(group), true);
  assert.equal(NXI.app.isLaunchClick(li.nxiValue), false);
  assert.equal(NXI.app.isLaunchClick(li.nxiBox), false);
  assert.equal(NXI.app.isLaunchClick(li), false);
  assert.equal(NXI.app.isLaunchClick(null), false);
});
