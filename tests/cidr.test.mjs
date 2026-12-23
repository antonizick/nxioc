// NXI cidr.test.mjs: Phase 07a CIDR blocks as an IOC type (spec §4.12, ADR-0022, ADR-0012 addendum): extraction rules,
// classify/key/defang/format, the size cue, the list store and selection, the card's CIDR Add and network-only card,
// lookup URLs with a literal "/", the reserved skip and hostile input. Documentation ranges and public infrastructure only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadNXI, fakeClock, fakeFetch } from './helpers.mjs';

const fx = (name) => JSON.parse(readFileSync(new URL(`fixtures/${name}.json`, import.meta.url), 'utf8'));
const ok = (name) => ({ status: 200, body: fx(name) });
const plain = (v) => JSON.parse(JSON.stringify(v));
const FILES = ['tlds.js', 'extract.js', 'links.js', 'lookup.js', 'card.js'];
const X = loadNXI(['tlds.js', 'extract.js']).extract;
const groups = (text) => {
  const r = X.extract(text);
  return plain({ ips: r.ips.map((i) => i.value), cidrs: r.cidrs.map((i) => i.value), domains: r.domains.map((i) => i.value) });
};
const sec = (m, key) => m.sections.find((s) => s.key === key);
const rowOf = (section, label) => section.rows.find((r) => r.label === label);

function setup(routes) {
  const clock = fakeClock();
  const ff = fakeFetch(clock, routes);
  const NXI = loadNXI(FILES, { fetch: ff.fetch, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout, AbortController });
  return { NXI, C: NXI.card, L: NXI.lookup, clock, ff };
}
const RDAP_24 = 'https://rdap.org/ip/8.8.8.0/24';
const PREFIX_24 = 'https://stat.ripe.net/data/prefix-overview/data.json?resource=8.8.8.0/24';
const RIR_24 = 'https://stat.ripe.net/data/rir/data.json?resource=8.8.8.0/24&lod=2';
const net24 = [[RDAP_24, ok('rdap-ip-8.8.8.0-24')], [PREFIX_24, ok('ripe-prefix-8.8.8.0-24')], [RIR_24, ok('ripe-rir-8.8.8.0-24')]];

// ---------------------------------------------------------------- extraction (§4.12 grammar)
// [input, { ips, cidrs, domains }]
const CASES = [
  ['block 203.0.113.0/24 and 198.51.100.7', { ips: ['198.51.100.7'], cidrs: ['203.0.113.0/24'], domains: [] }],
  ['hxxp://203.0.113.45/24', { ips: ['203.0.113.45'], cidrs: [], domains: [] }],
  ['https://203.0.113.0/24', { ips: ['203.0.113.0'], cidrs: [], domains: [] }],
  ['hxxps[://]203.0.113.0/24', { ips: ['203.0.113.0'], cidrs: [], domains: [] }],
  ['10/12/2024', { ips: [], cidrs: [], domains: [] }],
  ['see /24/ and 1.2.3.0/24/x', { ips: ['1.2.3.0'], cidrs: [], domains: [] }],
  ['8.8.8.0/33', { ips: ['8.8.8.0'], cidrs: [], domains: [] }],
  ['8.8.8.0/024', { ips: ['8.8.8.0'], cidrs: [], domains: [] }],
  ['8.8.8.0/2400', { ips: ['8.8.8.0'], cidrs: [], domains: [] }],
  ['8.8.8.0/24x', { ips: ['8.8.8.0'], cidrs: [], domains: [] }],
  ['8.8.8.0/24.5', { ips: ['8.8.8.0'], cidrs: [], domains: [] }],
  ['8.8.8.0/', { ips: ['8.8.8.0'], cidrs: [], domains: [] }],
  ['block 10.0.0.0/8.', { ips: [], cidrs: ['10.0.0.0/8'], domains: [] }],
  ['(8.8.8.0/24), 1.1.1.0/24;', { ips: [], cidrs: ['8.8.8.0/24', '1.1.1.0/24'], domains: [] }],
  ['src:192.0.2.0/24', { ips: [], cidrs: ['192.0.2.0/24'], domains: [] }],
  ['203[.]0[.]113[.]0/24', { ips: [], cidrs: ['203.0.113.0/24'], domains: [] }],
  ['8.8.8.8/32 and 8.8.8.8', { ips: ['8.8.8.8'], cidrs: ['8.8.8.8/32'], domains: [] }],
  ['0.0.0.0/0', { ips: [], cidrs: ['0.0.0.0/0'], domains: [] }],
  ['2001:4860::/32', { ips: [], cidrs: ['2001:4860::/32'], domains: [] }],
  ['2001:DB8::/48', { ips: [], cidrs: ['2001:db8::/48'], domains: [] }],
  ['::/0', { ips: [], cidrs: ['::/0'], domains: [] }],
  ['2001:4860::/129', { ips: ['2001:4860::'], cidrs: [], domains: [] }],
  ['2001:db8::1/64', { ips: [], cidrs: ['2001:db8::1/64'], domains: [] }],
  ['2001[:]db8::/32', { ips: [], cidrs: ['2001:db8::/32'], domains: [] }],
  ['example.com/24', { ips: [], cidrs: [], domains: ['example.com'] }],
  [':: alone and ::/', { ips: [], cidrs: [], domains: [] }],
];

test(`CIDR extraction: ${CASES.length} table cases (lengths, boundaries, URL paths, dates, defanged, IPv6)`, () => {
  for (const [input, expected] of CASES) assert.deepEqual(groups(input), expected, JSON.stringify(input));
});

test('CIDR dedupe is by normalised network (first spelling kept); reserved label from the network address', () => {
  assert.deepEqual(groups('203.0.113.45/24 then 203.0.113.0/24 and 203.0.113.0/25').cidrs, ['203.0.113.45/24', '203.0.113.0/25']);
  assert.deepEqual(groups('2001:db8::/32 2001:DB8:0:0::/32 2001:db8::/33').cidrs, ['2001:db8::/32', '2001:db8::/33']);
  const r = plain(X.extract('10.0.0.0/8 8.8.8.0/24 fe80::/10 ::/0'));
  assert.deepEqual(r.cidrs, [
    { value: '10.0.0.0/8', type: 'cidr', reserved: 'private (RFC 1918)' },
    { value: '8.8.8.0/24', type: 'cidr' },
    { value: 'fe80::/10', type: 'cidr', reserved: 'link-local' },
    { value: '::/0', type: 'cidr', reserved: 'unspecified' },
  ]);
  assert.equal(r.total, 4);
});

test('CIDR group order: IPs, CIDRs, domains, hashes in format (Copy all)', () => {
  const r = X.extract('evil.example.net 203.0.113.0/24 198.51.100.7');
  assert.equal(X.format(r, 'raw'), '198.51.100.7\n203.0.113.0/24\nevil.example.net');
  assert.equal(X.format(r, 'defanged'), '198.51.100[.]7\n203.0.113[.]0/24\nevil.example[.]net');
});

test('classify, key, defang and cidrNetwork for CIDR values', () => {
  assert.deepEqual(plain(X.classify(' 8.8.8.0/24 ')), { value: '8.8.8.0/24', type: 'cidr' });
  assert.deepEqual(plain(X.classify('2001:4860::/32')), { value: '2001:4860::/32', type: 'cidr' });
  assert.deepEqual(plain(X.classify('2001:DB8::/32')), { value: '2001:db8::/32', type: 'cidr', reserved: 'documentation' });
  for (const bad of ['8.8.8.0/33', '8.8.8.0/024', '8.8.8.0/', '/24', '8.8.8/24', '8.8.8.0/24/1', '2001::/129', 'a.b/24', '8.8.8.0 /24', '']) {
    assert.equal(X.classify(bad), null, bad);
  }
  assert.equal(X.key({ type: 'cidr', value: '203.0.113.45/24' }), 'c4:203.0.113.0/24');
  assert.equal(X.key({ type: 'cidr', value: '2001:db8::/32' }), X.key({ type: 'cidr', value: '2001:DB8:0::/32' }));
  assert.equal(X.key({ type: 'cidr', value: '8.8.8.0/33' }), null);
  assert.equal(X.key({ type: 'ipv4', value: '8.8.8.0/24' }), null);
  assert.equal(X.defang({ type: 'cidr', value: '203.0.113.0/24' }), '203.0.113[.]0/24');
  assert.equal(X.defang({ type: 'cidr', value: '2001:4860::/32' }), '2001:4860:[:]/32');
  assert.equal(X.defang('198.51.100.0/24'), '198.51.100[.]0/24');
  for (const v of ['203.0.113.0/24', '2001:4860::/32', '::/0']) assert.equal(X.refang(X.defang({ type: 'cidr', value: v })), v);
  assert.equal(X.cidrNetwork('203.0.113.45/24'), '203.0.113.0/24');
  assert.equal(X.cidrNetwork('2001:4860:4860::8888/32'), '2001:4860::/32');
  assert.equal(X.cidrNetwork('2001:db8:1:2:3:4:5:6/128'), '2001:db8:1:2:3:4:5:6/128');
  assert.equal(X.cidrNetwork('8.8.8.8'), null);
});

// ---------------------------------------------------------------- list: size cue, store, selection
test('cidrSize: row title text and the broad threshold (< /16 IPv4, < /32 IPv6)', () => {
  const { app } = loadNXI(['tlds.js', 'extract.js', 'app.js']);
  assert.deepEqual(plain(app.cidrSize('172.64.0.0/13')), { len: 13, family: 4, text: '/13 · 524,288 addresses', broad: true });
  assert.equal(app.cidrSize('8.8.8.0/24').text, '/24 · 256 addresses');
  assert.equal(app.cidrSize('8.8.8.0/24').broad, false);
  assert.equal(app.cidrSize('10.0.0.0/16').broad, false);
  assert.equal(app.cidrSize('10.0.0.0/15').broad, true);
  assert.equal(app.cidrSize('0.0.0.0/0').text, '/0 · 4,294,967,296 addresses');
  assert.equal(app.cidrSize('8.8.8.8/32').text, '/32 · 1 address');
  assert.equal(app.cidrSize('2001:4860::/32').text, '/32 · 2^96 addresses');
  assert.equal(app.cidrSize('2001:4860::/32').broad, false);
  assert.equal(app.cidrSize('2000::/3').broad, true);
  assert.equal(app.cidrSize('8.8.8.8'), null);
  assert.equal(app.cidrSize(null), null);
});

test('added store and selection with a cidrs group: merge order, extracted wins, block message order', () => {
  const NXI = loadNXI(['tlds.js', 'extract.js', 'app.js']);
  const store = NXI.app.createAdded();
  const r = NXI.extract.extract('evil.example.net 198.51.100.7 203.0.113.0/24');
  store.merge(r);
  const res = store.add(['8.8.8.0/24', '203.0.113.9/24', 'not a cidr', '8.8.8.0/33'], {
    from: '8.8.8.8', field: 'CIDR', sources: { '8.8.8.0/24': 'RDAP' },
  });
  assert.deepEqual(plain(res.added.map((i) => i.value)), ['8.8.8.0/24']);
  assert.deepEqual(plain(res.skipped), { duplicate: 1, invalid: 2 }); // 203.0.113.9/24 is the extracted 203.0.113.0/24
  assert.deepEqual(plain(res.added[0].added), { from: '8.8.8.8', field: 'CIDR', source: 'RDAP' });
  let m = store.merge(r);
  assert.deepEqual(plain(m.cidrs.map((i) => i.value)), ['203.0.113.0/24', '8.8.8.0/24']);
  assert.equal(m.total, 4);
  assert.ok(store.has('8.8.8.0/24') && store.isAdded('8.8.8.0/24'));
  const sel = NXI.app.createSelection();
  sel.setResult(m);
  for (const v of ['evil.example.net', '8.8.8.0/24', '198.51.100.7']) sel.set({ value: v }, true);
  assert.equal(sel.message('SOC please block: ', 'defanged'), 'SOC please block:\n198.51.100[.]7\n8.8.8[.]0/24\nevil.example[.]net');
  assert.equal(NXI.extract.format(m, 'raw'), '198.51.100.7\n203.0.113.0/24\n8.8.8.0/24\nevil.example.net');
  // The memo now contains the added range (another spelling of the same network): extracted wins.
  m = store.merge(NXI.extract.extract('8.8.8.77/24'));
  assert.deepEqual(plain(m.cidrs.map((i) => i.value)), ['8.8.8.77/24']);
  assert.equal(store.count(), 0);
});

// ---------------------------------------------------------------- card: Add on the CIDR row
test('Add: the 8.8.8.8 CIDR row adds 8.8.8.0/24 (sources agree: one candidate, provenance RDAP)', async () => {
  const { C, L, clock } = setup([
    ['https://rdap.org/ip/8.8.8.8', ok('rdap-ip-8.8.8.8')],
    ['https://stat.ripe.net/data/prefix-overview/data.json?resource=8.8.8.8', ok('ripe-prefix-8.8.8.8')],
    ['https://stat.ripe.net/data/rir/data.json?resource=8.8.8.8&lod=2', ok('ripe-rir-8.8.8.8')],
  ]);
  const ioc = { type: 'ipv4', value: '8.8.8.8' };
  const entry = L.run(ioc);
  await clock.runAll();
  const cidr = rowOf(sec(plain(C.buildModel(ioc, entry)), 'network'), 'CIDR');
  assert.equal(cidr.value, '8.8.8.0/24');
  assert.deepEqual(cidr.alt, []);
  assert.deepEqual(cidr.add, { field: 'CIDR', from: '8.8.8.8', candidates: ['8.8.8.0/24'], sources: { '8.8.8.0/24': 'RDAP' } });
});

test('Add: disagreeing sources (real Cloudflare RDAP + RIPEstat) add both CIDRs, each naming its source; resolved IP too', async () => {
  const ip = '172.66.147.243';
  const routes = [
    [`https://rdap.org/ip/${ip}`, ok('rdap-ip-172.66.147.243')],
    [`https://stat.ripe.net/data/prefix-overview/data.json?resource=${ip}`, ok('ripe-prefix-172.66.147.243')],
  ];
  const { C, L, clock } = setup(routes);
  const ioc = { type: 'ipv4', value: ip };
  const entry = L.run(ioc);
  await clock.runAll();
  const cidr = rowOf(sec(plain(C.buildModel(ioc, entry)), 'network'), 'CIDR');
  assert.equal(cidr.value, '172.64.0.0/13');
  assert.deepEqual(cidr.alt, ['RIPEstat: 172.66.144.0/20']); // visible text unchanged
  assert.deepEqual(cidr.add, {
    field: 'CIDR', from: ip, candidates: ['172.64.0.0/13', '172.66.144.0/20'],
    sources: { '172.64.0.0/13': 'RDAP', '172.66.144.0/20': 'RIPEstat' },
  });
  // The same row inside a domain card's "Resolves to" carries the domain as provenance.
  const d = setup([
    ['https://dns.google/resolve?name=example.com&type=A', { status: 200, body: { Status: 0, Answer: [{ type: 1, data: ip }] } }],
    ...routes,
  ]);
  const dom = { type: 'domain', value: 'example.com' };
  const de = d.L.run(dom);
  await d.clock.runAll();
  const resolved = sec(plain(d.C.buildModel(dom, de)), 'resolved');
  const rnet = resolved.children.find((c) => c.key === 'resolved-network');
  assert.deepEqual(rowOf(rnet, 'CIDR').add.candidates, ['172.64.0.0/13', '172.66.144.0/20']);
  assert.equal(rowOf(rnet, 'CIDR').add.from, 'example.com');
});

test('Add: RDAP lists several CIDRs (split on ", "); non-CIDR and hostile alternatives are shown but never offered', () => {
  const { C } = setup([]);
  const entry = { status: 'done', sources: { 'rdap-ip': 'ok', 'ripe-prefix': 'ok' }, sections: { network: {
    cidr: '198.51.100.0/25, 198.51.100.128/25', from: { cidr: 'rdap-ip' },
    alt: { cidr: [{ value: '<img src=x onerror=alert(1)>', source: 'ripe-prefix' }, { value: 'A'.repeat(5000), source: 'ripe-prefix' },
      { value: '8.8.8.0/33', source: 'ripe-prefix' }, { value: '8.8.8.8', source: 'ripe-prefix' }] },
  } } };
  const cidr = rowOf(sec(plain(C.buildModel({ type: 'ipv4', value: '8.8.8.8' }, entry)), 'network'), 'CIDR');
  assert.deepEqual(cidr.add.candidates, ['198.51.100.0/25', '198.51.100.128/25']);
  assert.equal(cidr.alt[0], 'RIPEstat: <img src=x onerror=alert(1)>');
  assert.ok(cidr.alt[1].length <= C.MAX_TEXT + 'RIPEstat: '.length);
  const none = { status: 'done', sources: { 'rdap-ip': 'ok' }, sections: { network: { cidr: 'A'.repeat(5000), from: { cidr: 'rdap-ip' } } } };
  const row2 = rowOf(sec(plain(C.buildModel({ type: 'ipv4', value: '8.8.8.8' }, none)), 'network'), 'CIDR');
  assert.equal(row2.add, undefined);
  assert.equal(row2.value.length, C.MAX_TEXT);
});

// ---------------------------------------------------------------- CIDR card and lookups
test('CIDR card: RDAP + RIPEstat with a literal "/", Location (country) and Network only, gray, IPinfo range link, no VT', async () => {
  const { C, L, clock, ff } = setup(net24);
  const ioc = { type: 'cidr', value: '8.8.8.0/24' };
  const entry = L.run(ioc);
  await clock.runAll();
  assert.deepEqual(ff.log.map((r) => r.url), [RDAP_24, PREFIX_24, RIR_24]); // no InternetDB, no ipinfo
  const m = plain(C.buildModel(ioc, entry, { mode: 'defanged' }));
  assert.equal(m.display, '8.8.8[.]0/24');
  assert.equal(m.typeLabel, 'CIDR');
  assert.equal(m.reserved, null);
  assert.deepEqual(m.sections.map((s) => [s.key, s.state]), [['location', 'ready'], ['network', 'ready']]);
  assert.deepEqual(sec(m, 'location').rows.map((r) => r.label), ['Country']);
  assert.match(rowOf(sec(m, 'location'), 'Country').value, /United States \(US\)$/);
  const net = sec(m, 'network');
  assert.equal(rowOf(net, 'ASN').value, 'AS15169');
  assert.equal(rowOf(net, 'Holder').value, 'GOOGLE - Google LLC');
  assert.equal(rowOf(net, 'Range').value, '8.8.8.0 - 8.8.8.255');
  assert.equal(rowOf(net, 'Allocation').value, 'DIRECT ALLOCATION');
  assert.deepEqual(rowOf(net, 'CIDR').add.candidates, ['8.8.8.0/24']); // its own range: the button shows "Added"
  assert.deepEqual(m.indicators, { level: 'gray', text: 'No signals' });
  assert.equal(m.links.vt, null);
  assert.equal(m.links.ipinfo, 'https://ipinfo.io/ips/8.8.8.0/24');
  assert.equal(m.links.abuseipdb, 'https://www.abuseipdb.com/check-block/8.8.8.0/24');
  assert.equal(m.reputation, 'Reputation checks live on AbuseIPDB');
  assert.doesNotMatch(JSON.stringify(m), /score|verdict|malicious|clean/i);
});

test('CIDR card with no verified launch page (IPv6, /13): no links, the reputation block says why', () => {
  const { C } = setup([]);
  for (const v of ['2001:4860::/32', '172.64.0.0/13']) {
    const m = plain(C.buildModel(X.classify(v), { status: 'done', sections: {}, sources: {} }));
    assert.deepEqual(m.links, { vt: null, ipinfo: null, abuseipdb: null }, v);
    assert.equal(m.reputation, 'No reputation page for ranges; open an address from the range instead');
  }
});

test('CIDR lookups: host bits are normalised in the URL; IPv6 keeps ":" and "/" literal; replay is cached', async () => {
  const { L, clock, ff } = setup(net24);
  L.run({ type: 'cidr', value: '8.8.8.77/24' });
  await clock.runAll();
  assert.equal(ff.log[0].url, RDAP_24);
  const n = ff.log.length;
  L.run({ type: 'cidr', value: '8.8.8.77/24' });
  await clock.runAll();
  assert.equal(ff.log.length, n);
  const v6 = L.sources.find((s) => s.id === 'rdap-ip').url('2001:4860:4860::8888/32', 'cidr');
  assert.equal(v6, 'https://rdap.org/ip/2001:4860::/32');
  assert.deepEqual(plain(L.sourcesFor('cidr').map((s) => s.id)), ['rdap-ip', 'ripe-prefix', 'ripe-rir']);
});

test('CIDR lookups: reserved, invalid and Live-off ranges make no request; the reserved card says "range"', async () => {
  const { C, L, clock, ff } = setup(net24);
  for (const v of ['10.0.0.0/8', '203.0.113.0/24', '0.0.0.0/0', '::/0', 'fe80::/10', '2001:db8::/32']) {
    const e = L.run(X.classify(v));
    assert.equal(e.skipped, 'reserved', v);
    if (v === '10.0.0.0/8') {
      const m = plain(C.buildModel(X.classify(v), e));
      assert.equal(m.note.text, 'Private/reserved range (private (RFC 1918)): no public data.');
      assert.equal(m.reserved, 'private (RFC 1918)');
    }
  }
  // Reserved by network address even when the IOC object carries no label (e.g. built by hand).
  assert.equal(L.run({ type: 'cidr', value: '192.168.7.0/24' }).skipped, 'reserved');
  for (const v of ['8.8.8.0/33', '8.8.8.0/024', '8.8.8.0', '8.8.8.0/24?x', '../8.8.8.0/24']) {
    assert.equal(L.run({ type: 'cidr', value: v }).skipped, 'invalid', v);
  }
  assert.equal(L.run({ type: 'cidr', value: '8.8.8.0/24' }, null, { live: false }).skipped, 'live-off');
  await clock.runAll();
  assert.equal(ff.log.length, 0);
});

test('launch links: a CIDR never yields a VT link; IPinfo only for IPv4 /8, /16, /24, inside the fixed template', () => {
  const NXI = loadNXI(FILES);
  assert.equal(NXI.links.vt({ type: 'cidr', value: '8.8.8.0/24' }), null);
  assert.equal(NXI.links.ipinfo({ type: 'cidr', value: '8.8.0.0/16' }), 'https://ipinfo.io/ips/8.8.0.0/16');
  assert.equal(NXI.links.ipinfo({ type: 'cidr', value: '8.1.2.3/8' }), 'https://ipinfo.io/ips/8.0.0.0/8');
  for (const v of ['2001:4860:4860::8888/32', '2001:4860::/48', '172.64.0.0/13', '8.8.8.0/25', '8.8.8.0/23', '8.8.8.8/32', '0.0.0.0/0']) {
    assert.equal(NXI.links.ipinfo({ type: 'cidr', value: v }), null, v); // ipinfo answers 404 for these (docs/NXI_QA.md)
  }
  for (const v of ['../../evil/24', '8.8.8.0/24?x=1', '8.8.8.0/24#f', 'javascript:alert(1)/24', '8.8.8.0/33', '//evil.example/8']) {
    assert.equal(NXI.links.ipinfo({ type: 'cidr', value: v }), null, v);
  }
  const href = NXI.links.ipinfo({ type: 'cidr', value: '203.0.113.45/24' });
  assert.equal(new URL(href).host, 'ipinfo.io');
  assert.match(href, /^https:\/\/ipinfo\.io\/ips\/[0-9.]+\/(8|16|24)$/);
  assert.doesNotMatch(href.split('/').pop(), /[/?#]/);
});

test('AbuseIPDB block links: only the lengths verified in a browser (Phase 08b)', () => {
  const NXI = loadNXI(FILES);
  const ab = (v) => NXI.links.abuseipdb({ type: 'cidr', value: v });
  assert.equal(ab('8.8.8.0/24'), 'https://www.abuseipdb.com/check-block/8.8.8.0/24');
  assert.equal(ab('8.8.8.77/28'), 'https://www.abuseipdb.com/check-block/8.8.8.64/28');
  assert.equal(ab('2001:4860:4860::/64'), 'https://www.abuseipdb.com/check-block/2001:4860:4860::/64');
  for (const v of ['8.8.0.0/16', '8.8.8.0/23', '8.0.0.0/8', '2001:4860:4860::/48', '2001:4860::/32', '2001:4860:4860::/55']) assert.equal(ab(v), null, v);
});
