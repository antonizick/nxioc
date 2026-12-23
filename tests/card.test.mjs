// NXI card.test.mjs: pure card helpers in node:vm without a DOM: positionCard (edges, corners, flips, tiny viewports),
// the card view model built from real fixture entries (progressive, failed, skipped), formatters, and NXI.audio.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadNXI, fakeClock, fakeFetch } from './helpers.mjs';

const fx = (name) => JSON.parse(readFileSync(new URL(`fixtures/${name}.json`, import.meta.url), 'utf8'));
const plain = (v) => JSON.parse(JSON.stringify(v));
const ok = (name) => ({ status: 200, body: fx(name) });
const SHA256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
const FILES = ['tlds.js', 'extract.js', 'links.js', 'lookup.js', 'card.js', 'audio.js'];

function setup(routes) {
  const clock = fakeClock();
  const ff = fakeFetch(clock, routes);
  const NXI = loadNXI(FILES, { fetch: ff.fetch, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout, AbortController });
  return { NXI, C: NXI.card, L: NXI.lookup, clock, ff };
}
const ip8888 = [
  ['https://rdap.org/ip/8.8.8.8', ok('rdap-ip-8.8.8.8')],
  ['https://stat.ripe.net/data/prefix-overview/data.json?resource=8.8.8.8', ok('ripe-prefix-8.8.8.8')],
  ['https://stat.ripe.net/data/rir/data.json?resource=8.8.8.8&lod=2', ok('ripe-rir-8.8.8.8')],
  ['https://internetdb.shodan.io/8.8.8.8', ok('internetdb-8.8.8.8')],
  ['https://ipinfo.io/8.8.8.8/json', ok('ipinfo-8.8.8.8')],
];
const sec = (model, key) => model.sections.find((s) => s.key === key);
const rowOf = (section, label) => section.rows.find((r) => r.label === label);

// ---------------------------------------------------------------- positionCard (R15)
test('positionCard: 12 px right of and below the pointer when it fits', () => {
  const { C } = setup([]);
  assert.deepEqual(plain(C.positionCard({ x: 100, y: 100 }, { w: 300, h: 200 }, { w: 1200, h: 800 })), { x: 112, y: 112, left: false, up: false });
});

test('positionCard: flips left at the right edge, up at the bottom edge, both in the corner', () => {
  const { C } = setup([]);
  const vp = { w: 1000, h: 700 };
  assert.deepEqual(plain(C.positionCard({ x: 900, y: 100 }, { w: 300, h: 200 }, vp)), { x: 588, y: 112, left: true, up: false });
  assert.deepEqual(plain(C.positionCard({ x: 100, y: 650 }, { w: 300, h: 200 }, vp)), { x: 112, y: 438, left: false, up: true });
  assert.deepEqual(plain(C.positionCard({ x: 990, y: 695 }, { w: 300, h: 200 }, vp)), { x: 678, y: 483, left: true, up: true });
  assert.deepEqual(plain(C.positionCard({ x: 0, y: 0 }, { w: 300, h: 200 }, vp)), { x: 12, y: 12, left: false, up: false });
});

test('positionCard: neither side fits -> the roomier side, clamped inside the 8 px margin', () => {
  const { C } = setup([]);
  // 500 px wide card, pointer in the middle of a 600 px viewport: neither side has 500 px.
  const p = C.positionCard({ x: 320, y: 100 }, { w: 500, h: 100 }, { w: 600, h: 800 });
  assert.equal(p.left, true); // 320 px of room on the left vs 268 on the right
  assert.equal(p.x, 8);       // 320 - 12 - 500 would be off screen: clamped to the margin
  assert.ok(p.x + 500 <= 592);
});

test('positionCard: tiny viewports pin the card to the top-left margin, never negative', () => {
  const { C } = setup([]);
  for (const ptr of [{ x: 0, y: 0 }, { x: 150, y: 100 }, { x: 299, y: 199 }]) {
    const p = C.positionCard(ptr, { w: 416, h: 600 }, { w: 300, h: 200 });
    assert.equal(p.x, 8);
    assert.equal(p.y, 8);
  }
});

test('positionCard: every result stays on screen (grid sweep)', () => {
  const { C } = setup([]);
  const vp = { w: 1280, h: 720 };
  const size = { w: 416, h: 380 };
  for (let x = 0; x <= vp.w; x += 40) {
    for (let y = 0; y <= vp.h; y += 40) {
      const p = C.positionCard({ x, y }, size, vp);
      assert.ok(p.x >= 8 && p.x + size.w <= vp.w - 8, `x ${p.x} for ${x},${y}`);
      assert.ok(p.y >= 8 && p.y + size.h <= vp.h - 8, `y ${p.y} for ${x},${y}`);
    }
  }
});

test('positionCard: a kept side is clamped when the card grows instead of jumping to the other side', () => {
  const { C } = setup([]);
  const vp = { w: 1000, h: 700 };
  const first = C.positionCard({ x: 100, y: 300 }, { w: 300, h: 150 }, vp);
  assert.equal(first.up, false);
  const grown = C.positionCard({ x: 100, y: 300 }, { w: 300, h: 600 }, vp, { left: first.left, up: first.up });
  assert.deepEqual(plain(grown), { x: 112, y: 92, left: false, up: false }); // 700 - 8 - 600, still the "down" side
  const fresh = C.positionCard({ x: 100, y: 300 }, { w: 300, h: 600 }, vp);
  assert.equal(fresh.up, false); // not enough room either way: the roomier side (below) wins
});

test('positionCard: malformed input never yields NaN', () => {
  const { C } = setup([]);
  for (const args of [[], [null, null, null], [{ x: 'a' }, { w: NaN }, { w: Infinity, h: -5 }], [{ x: 5, y: 5 }, {}, { w: 100, h: 100 }]]) {
    const p = C.positionCard(...args);
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y), JSON.stringify(args));
  }
});

// ---------------------------------------------------------------- formatters
test('formatAge and formatDate', () => {
  const { C } = setup([]);
  assert.equal(C.formatAge(0), '0 days old');
  assert.equal(C.formatAge(1), '1 day old');
  assert.equal(C.formatAge(45), '1 month old');
  assert.equal(C.formatAge(400), '1 year old');
  assert.equal(C.formatAge(11080), '30 years old');
  assert.equal(C.formatAge(-1), null);
  assert.equal(C.formatAge('x'), null);
  assert.equal(C.formatDate('1995-08-14T04:00:00Z'), '1995-08-14');
  assert.equal(C.formatDate('not a date'), 'not a date');
  assert.equal(C.formatDate(null), null);
});

// ---------------------------------------------------------------- view model from real fixture entries
test('8.8.8.8: real Location, Network and Exposure rows, VT and IPinfo links, neutral reputation', async () => {
  const { C, L, clock } = setup(ip8888);
  const ioc = { type: 'ipv4', value: '8.8.8.8' };
  const entry = L.run(ioc);
  await clock.runAll();
  const m = plain(C.buildModel(ioc, entry, { mode: 'raw' }));
  assert.deepEqual(m.sections.map((s) => [s.key, s.state]), [['location', 'ready'], ['network', 'ready'], ['exposure', 'ready']]);
  const loc = sec(m, 'location');
  assert.equal(rowOf(loc, 'City').value, 'Mountain View');
  assert.match(rowOf(loc, 'Country').value, /^\u{1F1FA}\u{1F1F8} United States \(US\)$/u);
  const net = sec(m, 'network');
  assert.equal(rowOf(net, 'ASN').value, 'AS15169');
  assert.ok(rowOf(net, 'CIDR').value.includes('8.8.8.0/24'));
  assert.ok(net.sources.includes('RDAP') && net.sources.includes('RIPEstat'));
  const exp = sec(m, 'exposure');
  assert.deepEqual(rowOf(exp, 'Open ports').items, ['53', '443']);
  assert.equal(rowOf(exp, 'Hostnames').items[0], 'dns.google');
  assert.equal(m.typeLabel, 'IPv4');
  assert.equal(m.links.vt, 'https://www.virustotal.com/gui/ip-address/8.8.8.8');
  assert.equal(m.links.ipinfo, 'https://ipinfo.io/8.8.8.8');
  assert.equal(m.links.abuseipdb, 'https://www.abuseipdb.com/check/8.8.8.8');
  assert.equal(m.reputation, 'Reputation checks live on VirusTotal and AbuseIPDB');
  assert.equal(m.indicators.level, 'gray');
  assert.equal(m.indicators.text, '2 ports');
  assert.doesNotMatch(JSON.stringify(m), /score|verdict|malicious|clean/i);
});

test('progressive: every section starts as a skeleton; a partly answered section is ready with "more" pending', async () => {
  const { C, L, clock } = setup(ip8888);
  const ioc = { type: 'ipv4', value: '8.8.8.8' };
  let first = null;
  const entry = L.run(ioc, (e) => { if (!first) first = plain(C.buildModel(ioc, e)); });
  assert.deepEqual(first.sections.map((s) => s.state), ['loading', 'loading', 'loading']);
  assert.equal(first.indicators.text, 'No signals yet');
  await clock.runAll(3, true); // the first request (RDAP) has answered, the rest are pending
  const mid = plain(C.buildModel(ioc, entry));
  assert.equal(sec(mid, 'network').state, 'ready');
  assert.equal(sec(mid, 'network').more, true);
  assert.equal(sec(mid, 'exposure').state, 'loading');
});

test('example.com: registrar, dates with age, NS, null MX; "Resolves to" shows the first public IP\'s sections', async () => {
  const ip = '104.20.23.154';
  const { C, L, clock } = setup([
    ['https://dns.google/resolve?name=example.com&type=A', ok('dns-a-example.com')],
    ['https://dns.google/resolve?name=example.com&type=MX', ok('dns-mx-example.com')],
    ['https://dns.google/resolve?name=example.com&type=NS', ok('dns-ns-example.com')],
    ['https://rdap.org/domain/example.com', ok('rdap-domain-example.com')],
    [`https://rdap.org/ip/${ip}`, ok('rdap-ip-8.8.8.8')],
    [`https://internetdb.shodan.io/${ip}`, { status: 200, body: { ip, ports: [80, 443], tags: ['cdn'], hostnames: [], cpes: [], vulns: [] } }],
  ]);
  const ioc = { type: 'domain', value: 'example.com' };
  const entry = L.run(ioc);
  await clock.runAll();
  const m = plain(C.buildModel(ioc, entry, { mode: 'defanged' }));
  assert.equal(m.display, 'example[.]com');
  const d = sec(m, 'domain');
  assert.equal(rowOf(d, 'Registrar').value, 'RESERVED-Internet Assigned Numbers Authority');
  assert.match(rowOf(d, 'Created').value, /^1995-08-14 \(\d+ years old\)$/);
  assert.ok(rowOf(d, 'Expires'));
  assert.deepEqual(rowOf(d, 'Nameservers').items, ['elliott.ns.cloudflare.com', 'hera.ns.cloudflare.com']);
  assert.equal(rowOf(d, 'MX').value, 'accepts no mail (null MX, RFC 7505)');
  const r = sec(m, 'resolved');
  assert.deepEqual(rowOf(r, 'A records').items, ['104.20.23.154', '172.66.147.243']);
  assert.equal(r.subtitle, 'First public address: 104.20.23.154');
  // ARIN's RDAP carries no country and RIPEstat/ipinfo are not routed here, so Location is honestly unavailable.
  assert.deepEqual(r.children.map((c) => [c.key, c.state]), [['resolved-location', 'unavailable'], ['resolved-network', 'ready'], ['resolved-exposure', 'ready']]);
  assert.equal(m.indicators.level, 'amber');
  assert.equal(m.indicators.text, 'cdn · 2 ports');
  assert.equal(m.links.vt, 'https://www.virustotal.com/gui/domain/example.com');
  assert.equal(m.links.ipinfo, null);
});

test('domains: NXDOMAIN note; private A record shown without lookups; DNS failure is unavailable', async () => {
  const { C, L, clock } = setup([
    ['https://dns.google/resolve?name=nx.example.org&type=A', ok('dns-a-nxdomain')],
    ['https://dns.google/resolve?name=intranet.example.org&type=A', { status: 200, body: { Status: 0, Answer: [{ type: 1, data: '10.1.2.3' }] } }],
  ]);
  const nx = { type: 'domain', value: 'nx.example.org' };
  const intra = { type: 'domain', value: 'intranet.example.org' };
  const down = { type: 'domain', value: 'down.example.org' };
  const e1 = L.run(nx);
  const e2 = L.run(intra);
  const e3 = L.run(down);
  await clock.runAll();
  const m1 = plain(C.buildModel(nx, e1));
  assert.match(sec(m1, 'domain').note, /^NXDOMAIN/);
  assert.equal(sec(m1, 'resolved').note, 'No A records (NXDOMAIN).');
  const m2 = plain(C.buildModel(intra, e2));
  assert.equal(sec(m2, 'resolved').note, '10.1.2.3 is a private/reserved address (private (RFC 1918)): no public data.');
  const m3 = plain(C.buildModel(down, e3));
  assert.deepEqual(m3.sections.map((s) => s.state), ['unavailable', 'unavailable']);
  assert.ok(m3.links.vt);
});

test('hashes: known file with the CIRCL CC BY link; not found; CORS-blocked is unavailable; VT link for every type', async () => {
  const { C, L, clock } = setup([
    [`https://hashlookup.circl.lu/lookup/sha256/${SHA256}`, ok('hashlookup-sha256-empty')],
    [/sha1\/0{40}$/, { status: 404, body: { message: 'Non existing SHA-1' } }],
  ]);
  const known = { type: 'sha256', value: SHA256 };
  const missing = { type: 'sha1', value: '0'.repeat(40) };
  const blocked = { type: 'md5', value: 'd41d8cd98f00b204e9800998ecf8427e' };
  const [a, b, c] = [known, missing, blocked].map((i) => L.run(i));
  await clock.runAll();
  const mk = plain(C.buildModel(known, a));
  const h = sec(mk, 'hash');
  assert.equal(rowOf(h, 'Status').value, 'Known file');
  assert.equal(rowOf(h, 'Size').value, '0 bytes');
  assert.deepEqual(h.link, { href: 'https://www.circl.lu/services/hashlookup/', text: 'Data: CIRCL hashlookup (CC BY)' });
  assert.equal(mk.indicators.level, 'gray');
  assert.equal(mk.indicators.text, 'known file (CIRCL hashlookup)');
  assert.equal(mk.links.vt, `https://www.virustotal.com/gui/file/${SHA256}`);
  assert.equal(sec(plain(C.buildModel(missing, b)), 'hash').note, 'Not in CIRCL hashlookup.');
  const mc = plain(C.buildModel(blocked, c));
  assert.equal(sec(mc, 'hash').state, 'unavailable');
  assert.equal(mc.links.vt, 'https://www.virustotal.com/gui/file/d41d8cd98f00b204e9800998ecf8427e');
  assert.equal(mc.links.ipinfo, null);
});

test('every source failing: all sections unavailable, never an empty card, launch links intact', async () => {
  const { C, L, clock } = setup([]); // every URL answers with a network error
  const ioc = { type: 'ipv6', value: '2001:4860:4860::8888' };
  const entry = L.run(ioc);
  await clock.runAll();
  const m = plain(C.buildModel(ioc, entry));
  assert.deepEqual(m.sections.map((s) => s.state), ['unavailable', 'unavailable', 'unavailable']);
  assert.equal(C.UNAVAILABLE_TEXT, 'unavailable from keyless source');
  assert.equal(m.indicators.text, 'No signals');
  assert.equal(m.links.vt, 'https://www.virustotal.com/gui/ip-address/2001:4860:4860::8888');
  assert.equal(m.links.ipinfo, 'https://ipinfo.io/2001:4860:4860::8888');
});

test('ipinfo 429 is hidden: Location falls back to the RDAP/RIPEstat country with no city row', async () => {
  const routes = ip8888.slice(0, 4).concat([['https://ipinfo.io/8.8.8.8/json', { status: 429, body: { error: 'rate limited' } }]]);
  const { C, L, clock } = setup(routes);
  const ioc = { type: 'ipv4', value: '8.8.8.8' };
  const entry = L.run(ioc);
  await clock.runAll();
  const loc = sec(plain(C.buildModel(ioc, entry)), 'location');
  assert.deepEqual(loc.rows.map((r) => r.label), ['Country']);
  assert.ok(!loc.sources.includes('ipinfo'));
});

test('skips: reserved, Live lookups off and a cancelled entry show a note, no sections, and the launch buttons', async () => {
  const { C, L, ff } = setup(ip8888);
  const priv = { type: 'ipv4', value: '10.20.30.40', reserved: 'private (RFC 1918)' };
  const mr = plain(C.buildModel(priv, L.run(priv, null, { live: true })));
  assert.deepEqual([mr.note.kind, mr.sections.length, mr.reserved], ['reserved', 0, 'private (RFC 1918)']);
  assert.equal(mr.note.text, 'Private/reserved address (private (RFC 1918)): no public data.');
  assert.ok(mr.links.vt && mr.links.ipinfo);
  const pub = { type: 'ipv4', value: '8.8.8.8' };
  const ml = plain(C.buildModel(pub, L.run(pub, null, { live: false })));
  assert.equal(ml.note.kind, 'live-off');
  assert.match(ml.note.text, /^Live lookups are off/);
  assert.equal(ml.indicators.text, 'No signals (no lookup made)');
  assert.ok(ml.links.vt && ml.links.ipinfo);
  const mc = plain(C.buildModel(pub, { value: '8.8.8.8', type: 'ipv4', status: 'done', cancelled: true, sections: {}, sources: { 'rdap-ip': 'pending' } }));
  assert.equal(mc.note.kind, 'live-off');
  assert.equal(ff.log.length, 0);
});

test('disagreeing values are shown side by side with their source; CPEs collapse beyond 5', () => {
  const { C } = setup([]);
  const entry = {
    value: '192.0.2.1', type: 'ipv4', status: 'done', sources: { 'rdap-ip': 'ok', 'ripe-prefix': 'ok', internetdb: 'ok' },
    sections: {
      network: { asn: 64500, holder: 'EXAMPLE-NET', from: { asn: 'rdap-ip', holder: 'ripe-prefix' }, alt: { asn: [{ value: 64501, source: 'ripe-prefix' }] } },
      exposure: { ports: [22], hostnames: [], tags: [], vulnCount: 0, cpes: ['a', 'b', 'c', 'd', 'e', 'f', 'g'], from: { ports: 'internetdb' }, alt: {} },
    },
  };
  const m = plain(C.buildModel({ type: 'ipv4', value: '192.0.2.1' }, entry));
  assert.deepEqual(rowOf(sec(m, 'network'), 'ASN'), { label: 'ASN', value: 'AS64500', alt: ['RIPEstat: AS64501'] });
  const cpes = rowOf(sec(m, 'exposure'), 'CPEs');
  assert.deepEqual([cpes.items.length, cpes.more], [5, ['f', 'g']]);
  assert.equal(sec(m, 'location').state, 'unavailable');
});

test('buildModel survives malformed entries and unknown types', () => {
  const { C } = setup([]);
  for (const e of [null, undefined, 42, { sections: null }, { status: 'done', sections: { network: 'x' }, sources: {} }]) {
    const m = C.buildModel({ type: 'ipv4', value: '8.8.8.8' }, e);
    assert.ok(m.links.vt);
  }
  const u = C.buildModel({ type: 'url', value: 'x' }, { status: 'done', sections: {}, sources: {} });
  assert.deepEqual([u.sections.length, u.links.vt], [0, null]);
});

// ---------------------------------------------------------------- NXI.audio (R16, B5)
function fakeAudio() {
  const made = [];
  class Param { setValueAtTime() {} exponentialRampToValueAtTime() {} }
  class Ctx {
    constructor() { this.state = 'suspended'; this.currentTime = 0; this.destination = {}; made.push(this); }
    resume() { this.state = 'running'; return Promise.resolve(); }
    createOscillator() { return { frequency: new Param(), connect() {}, start() {}, stop() {} }; }
    createGain() { return { gain: new Param(), connect() {} }; }
  }
  return { Ctx, made };
}

test('audio: voices are quiet (gain <= 0.05) with a slight pitch per IOC type', () => {
  const { NXI } = setup([]);
  const A = NXI.audio;
  for (const kind of ['hover', 'click']) for (const t of ['ipv4', 'domain', 'sha256']) {
    for (const v of A.plan(kind, t)) assert.ok(v.gain > 0 && v.gain <= 0.05);
  }
  assert.deepEqual(plain(A.plan('hover', 'ipv4')), [{ type: 'sine', from: 1500, to: 2100, duration: 0.05, gain: 0.04 }]);
  assert.ok(A.plan('hover', 'domain')[0].from > 1500 && A.plan('hover', 'md5')[0].from < 1500);
  assert.equal(A.plan('click', 'ipv4').length, 2);
});

test('audio: no AudioContext while Sounds is off; created on prime() when on; hover throttled to one per 60 ms', () => {
  const fa = fakeAudio();
  const NXI = loadNXI(['audio.js'], { AudioContext: fa.Ctx });
  const A = NXI.audio;
  NXI.prefs = { sound: { on: false } };
  assert.equal(A.prime(), false);
  assert.equal(A.hover('ipv4', 1000), false);
  assert.equal(fa.made.length, 0);
  NXI.prefs.sound.on = true;
  assert.equal(A.hover('ipv4', 1000), false, 'no context before a user gesture');
  assert.equal(A.prime(), true);
  assert.equal(fa.made.length, 1);
  assert.equal(A.hover('ipv4', 2000), true);
  assert.equal(A.hover('ipv4', 2030), false);
  assert.equal(A.hover('ipv4', 2061), true);
  assert.equal(A.click('domain'), true);
  NXI.prefs.sound.on = false;
  assert.equal(A.click('domain'), false);
});

test('audio: never throws (no Web Audio, or a context that fails)', () => {
  const none = loadNXI(['audio.js'], {});
  none.prefs = { sound: { on: true } };
  assert.equal(none.audio.prime(), false);
  assert.equal(none.audio.hover('ipv4', 0), false);
  class Broken { constructor() { this.state = 'running'; } createOscillator() { throw new Error('boom'); } }
  const bad = loadNXI(['audio.js'], { AudioContext: Broken });
  bad.prefs = { sound: { on: true } };
  assert.equal(bad.audio.prime(), true);
  assert.equal(bad.audio.click('ipv4'), false);
  class Throws { constructor() { throw new Error('denied'); } }
  const t = loadNXI(['audio.js'], { AudioContext: Throws });
  t.prefs = { sound: { on: true } };
  assert.equal(t.audio.prime(), false);
});

// ---------------------------------------------------------------- custom header link (settings at the top of src/app.js)
test('custom header link: shown only for a label of 2+ characters and an absolute http(s) URL', () => {
  const NXI = loadNXI(['app.js'], { URL });
  const f = NXI.app.customLink;
  assert.deepEqual(plain(f('Runbook', 'https://wiki.example.com/soc')), { label: 'Runbook', url: 'https://wiki.example.com/soc' });
  assert.deepEqual(plain(f('  OK  ', 'http://intranet.example.org/')), { label: 'OK', url: 'http://intranet.example.org/' });
  for (const [label, url] of [['', 'https://example.com/'], ['X', 'https://example.com/'], [' Y ', 'https://example.com/'], [null, 'https://example.com/'],
    ['Docs', ''], ['Docs', 'javascript:alert(1)'], ['Docs', 'data:text/html,x'], ['Docs', '/relative'], ['Docs', 'file:///etc/passwd']]) {
    assert.equal(f(label, url), null, `${label} ${url}`);
  }
});

// ---------------------------------------------------------------- Phase 06b: Add on Hostnames and A records (ADR-0020)
test('Add: the 8.8.8.8 Hostnames row carries an add spec with both hostnames; only the CIDR row also does', async () => {
  const { C, L, clock } = setup(ip8888);
  const ioc = { type: 'ipv4', value: '8.8.8.8' };
  const entry = L.run(ioc);
  await clock.runAll();
  const m = plain(C.buildModel(ioc, entry, { mode: 'defanged' }));
  const host = rowOf(sec(m, 'exposure'), 'Hostnames');
  assert.deepEqual(host.add, { field: 'Hostnames', from: '8.8.8.8', candidates: ['dns.google', 'indus.capgemini.com'] });
  const withAdd = m.sections.flatMap((s) => s.rows).filter((r) => r.add).map((r) => r.label);
  assert.deepEqual(withAdd, ['CIDR', 'Hostnames']); // CIDR: Phase 07a, ADR-0022 #4
});

test('Add: example.com A records get an add spec; Nameservers and MX never do; resolved Hostnames do', async () => {
  const ip = '104.20.23.154';
  const { C, L, clock } = setup([
    ['https://dns.google/resolve?name=example.com&type=A', ok('dns-a-example.com')],
    ['https://dns.google/resolve?name=example.com&type=MX', { status: 200, body: { Status: 0, Answer: [{ type: 15, data: '10 mail.example.com.' }] } }],
    ['https://dns.google/resolve?name=example.com&type=NS', ok('dns-ns-example.com')],
    ['https://rdap.org/domain/example.com', ok('rdap-domain-example.com')],
    [`https://internetdb.shodan.io/${ip}`, { status: 200, body: { ip, ports: [443], tags: [], hostnames: ['www.example.com', 'not a host'], cpes: [], vulns: [] } }],
  ]);
  const ioc = { type: 'domain', value: 'example.com' };
  const entry = L.run(ioc);
  await clock.runAll();
  const m = plain(C.buildModel(ioc, entry));
  const r = sec(m, 'resolved');
  assert.deepEqual(rowOf(r, 'A records').add, { field: 'A records', from: 'example.com', candidates: ['104.20.23.154', '172.66.147.243'] });
  const d = sec(m, 'domain');
  assert.ok(rowOf(d, 'Nameservers') && !rowOf(d, 'Nameservers').add);
  assert.ok(rowOf(d, 'MX') && !rowOf(d, 'MX').add);
  const exp = r.children.find((c) => c.key === 'resolved-exposure');
  assert.deepEqual(rowOf(exp, 'Hostnames').add, { field: 'Hostnames', from: 'example.com', candidates: ['www.example.com'] });
  assert.deepEqual(rowOf(exp, 'Hostnames').items, ['www.example.com', 'not a host']); // shown verbatim, only valid ones addable
});

test('Add: a single (reserved) A record is addable; only-invalid or hostile hostnames give no add and stay verbatim', async () => {
  const { C, L, clock } = setup([
    ['https://dns.google/resolve?name=intranet.example.org&type=A', { status: 200, body: { Status: 0, Answer: [{ type: 1, data: '10.1.2.3' }] } }],
    ['https://internetdb.shodan.io/192.0.2.1', { status: 200, body: { ip: '192.0.2.1', ports: [], tags: [], cpes: [], vulns: [],
      hostnames: ['<img src=x onerror=alert(1)>.example.com', 'foo.invalidtld', 'not a host', `${'a'.repeat(300)}.com`] } }],
  ]);
  const intra = { type: 'domain', value: 'intranet.example.org' };
  const e1 = L.run(intra);
  await clock.runAll();
  const r = sec(plain(C.buildModel(intra, e1)), 'resolved');
  assert.deepEqual(rowOf(r, 'A record').add, { field: 'A records', from: 'intranet.example.org', candidates: ['10.1.2.3'] });
  // InternetDB answers for a public-looking address are mapped directly (the reserved skip happens before lookup;
  // build the entry by hand so the hostile-hostname case is tested whatever the engine skips).
  const entry = { status: 'done', sources: { internetdb: 'ok' }, sections: { exposure: { ports: [], tags: [], cpes: [], vulnCount: 0,
    hostnames: ['<img src=x onerror=alert(1)>.example.com', 'foo.invalidtld', 'not a host', `${'a'.repeat(300)}.com`] } } };
  const m = plain(C.buildModel({ type: 'ipv4', value: '198.51.100.7' }, entry));
  const host = rowOf(sec(m, 'exposure'), 'Hostnames');
  assert.ok(host, 'Hostnames row present');
  assert.equal(host.add, undefined);
  assert.equal(host.items[0], '<img src=x onerror=alert(1)>.example.com');
});

test('Phase 08c: the footer list comes from NXI.links.all and KEEP_OPEN keeps the card open for row buttons', () => {
  const NXI = loadNXI(FILES);
  for (const ioc of [{ type: 'ipv4', value: '8.8.8.8' }, { type: 'domain', value: 'example.com' }, { type: 'sha256', value: SHA256 }, { type: 'cidr', value: '198.51.100.0/24' }]) {
    const m = NXI.card.buildModel(ioc, { status: 'done', sections: {}, sources: {} }, { mode: 'defanged' });
    assert.deepEqual(m.launch.map((l) => [l.id, l.href]), NXI.links.all(ioc).map((l) => [l.id, l.href]));
    for (const id of ['vt', 'ipinfo', 'abuseipdb']) assert.equal(m.links[id], NXI.links[id](ioc));
  }
  assert.ok(NXI.card.KEEP_OPEN.split(',').map((s) => s.trim()).includes('.row-launch'));
});
