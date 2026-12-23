// NXI hostile.test.mjs: Phase 07 hostile-input tests (docs/NXI_THREAT_MODEL.md): pasted markup, HTML and very long
// strings in API JSON, 10,000-element arrays, prototype-pollution keys, oversized bodies and link-template escapes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadNXI, fakeClock, fakeFetch } from './helpers.mjs';

const FILES = ['tlds.js', 'extract.js', 'links.js', 'lookup.js', 'card.js'];
const plain = (v) => JSON.parse(JSON.stringify(v));
const HTML = '<img src=x onerror="alert(1)"><script>alert(2)</script>';
const LONG = 'A'.repeat(5000);
const IP = '8.8.8.8';
const url = {
  rdap: 'https://rdap.org/ip/8.8.8.8',
  prefix: 'https://stat.ripe.net/data/prefix-overview/data.json?resource=8.8.8.8',
  rir: 'https://stat.ripe.net/data/rir/data.json?resource=8.8.8.8&lod=2',
  idb: 'https://internetdb.shodan.io/8.8.8.8',
  ipinfo: 'https://ipinfo.io/8.8.8.8/json',
};
const hostileRdap = {
  handle: HTML, name: LONG, type: HTML, country: 'US', startAddress: '8.8.8.0', endAddress: '8.8.8.255',
  entities: [{ roles: ['registrant'], vcardArray: ['vcard', [['fn', {}, 'text', HTML + LONG], ['kind', {}, 'text', 'org']]] }],
};
const hostileIdb = {
  ip: IP, ports: Array.from({ length: 10000 }, (_, i) => i + 1), hostnames: [HTML, LONG + '.example.com', 'dns.google'],
  cpes: Array.from({ length: 300 }, (_, i) => 'cpe:/a:' + HTML + i), tags: Array.from({ length: 50 }, (_, i) => 'tag' + i), vulns: [],
};

function setup(routes) {
  const clock = fakeClock();
  const ff = fakeFetch(clock, routes);
  const NXI = loadNXI(FILES, { fetch: ff.fetch, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout, AbortController });
  return { NXI, clock, ff };
}
async function hostileCard(extraRoutes = []) {
  const s = setup([
    [url.rdap, { status: 200, body: hostileRdap }],
    [url.prefix, { status: 200, body: { data: { resource: '8.8.8.0/24', asns: [{ asn: 15169, holder: HTML }] } } }],
    [url.rir, { status: 200, body: { data: { rirs: [{ rir: HTML, status: LONG, country: 'US' }] } } }],
    [url.idb, { status: 200, body: hostileIdb }],
    [url.ipinfo, { status: 200, body: { city: HTML, region: LONG, country: 'US', org: 'AS15169 ' + HTML } }],
    ...extraRoutes,
  ]);
  const ioc = { type: 'ipv4', value: IP };
  const entry = s.NXI.lookup.run(ioc);
  await s.clock.runAll();
  return { ...s, entry, model: plain(s.NXI.card.buildModel(ioc, entry, { mode: 'raw' })) };
}
const sec = (m, key) => m.sections.find((x) => x.key === key);
const rowOf = (section, label) => section.rows.find((r) => r.label === label);

test('hostile paste: markup around IOCs yields only the validated values, never markup', () => {
  const NXI = loadNXI(['tlds.js', 'extract.js']);
  const text = `<img src=x onerror="fetch('//198.51.100.9')">evil.example.net<script>alert(1)</script>
    <a href="javascript:alert(1)">203.0.113.5</a> "><svg/onload=alert(1)> ${'x'.repeat(100000)}.example.com
    javascript://example.org/%0aalert(1) data:text/html,<b>1</b> d41d8cd98f00b204e9800998ecf8427e"onmouseover="x`;
  const r = NXI.extract.extract(text);
  const values = [...r.ips, ...r.domains, ...r.hashes].map((i) => i.value);
  assert.deepEqual(values.sort(), ['198.51.100.9', '203.0.113.5', 'd41d8cd98f00b204e9800998ecf8427e', 'evil.example.net', 'example.org'].sort());
  for (const v of values) assert.match(v, /^[0-9a-z.:-]+$/, `inert value ${v}`);
});

test('HTML and 5,000-character strings in RDAP vcards, RIPEstat and ipinfo stay plain text, clipped to MAX_TEXT', async () => {
  const { NXI, model } = await hostileCard();
  const max = NXI.card.MAX_TEXT;
  assert.equal(max, 200);
  const net = sec(model, 'network');
  const org = rowOf(net, 'Organisation').value;
  assert.ok(org.startsWith(HTML), 'markup kept verbatim as text (rendered with textContent, S1)');
  assert.equal(org.length, max);
  assert.ok(org.endsWith('…'));
  assert.equal(rowOf(net, 'Net name').value.length, max);
  assert.equal(rowOf(net, 'Handle').value, HTML);
  for (const s of model.sections) for (const r of s.rows) {
    if (r.value !== undefined) assert.ok(r.value.length <= max + 40, `${r.label} ${r.value.length}`);
    for (const a of r.alt) assert.ok(a.length <= max + 30, `${r.label} alt ${a.length}`);
    for (const i of r.items || []) assert.ok(i.length <= max);
  }
  assert.equal(rowOf(sec(model, 'location'), 'Region').value.length, max);
});

test('InternetDB with 10,000 ports: 50 shown, 450 behind "more", 9,500 counted as not shown; tags capped in the strip', async () => {
  const { NXI, model } = await hostileCard();
  const exp = sec(model, 'exposure');
  const ports = rowOf(exp, 'Open ports');
  assert.equal(ports.items.length, NXI.card.ITEMS_VISIBLE);
  assert.equal(ports.more.length, NXI.card.ITEMS_MAX - NXI.card.ITEMS_VISIBLE);
  assert.equal(ports.omitted, 10000 - NXI.card.ITEMS_MAX);
  assert.deepEqual(ports.items.slice(0, 3), ['1', '2', '3']);
  const cpes = rowOf(exp, 'CPEs');
  assert.equal(cpes.items.length, 5);
  assert.equal(cpes.more.length, 295);
  assert.equal(cpes.omitted, undefined);
  // 50 tags: the strip lists 6 and a count, plus the port count; the level still counts every tag.
  assert.equal(model.indicators.level, 'amber');
  assert.equal(model.indicators.text, 'tag0 · tag1 · tag2 · tag3 · tag4 · tag5 · +44 more tags · 10000 ports');
});

test('hostile hostnames: markup and over-long names are shown verbatim but never offered to Add', async () => {
  const { model } = await hostileCard();
  const h = rowOf(sec(model, 'exposure'), 'Hostnames');
  assert.equal(h.items[0], HTML.toLowerCase());
  assert.ok(h.items[1].endsWith('…'));
  assert.deepEqual(h.add.candidates, ['dns.google']);
});

test('10,000-element arrays normalise in linear time', () => {
  const NXI = loadNXI(FILES);
  const big = { ports: Array.from({ length: 100000 }, (_, i) => i % 65536), hostnames: Array.from({ length: 20000 }, (_, i) => 'h' + i + '.example.com'), tags: [] };
  const t0 = performance.now();
  const out = NXI.lookup.normalize.internetdb(big);
  const ms = performance.now() - t0;
  assert.equal(out.exposure.ports.length, 65536);
  assert.equal(out.exposure.hostnames.length, 20000);
  assert.ok(ms < 500, `${ms.toFixed(0)} ms`);
});

test('prototype pollution: "__proto__" and "constructor" keys in a response never reach Object.prototype', async () => {
  const body = '{"__proto__":{"polluted":"yes","asn":1},"constructor":{"prototype":{"polluted":"yes"}},' +
    '"data":{"resource":"8.8.8.0/24","asns":[{"asn":15169,"holder":"x","__proto__":{"isAdmin":true}}]}}';
  const { NXI, clock } = setup([[url.prefix, { status: 200, body }]]);
  const entry = NXI.lookup.run({ type: 'ipv4', value: IP });
  await clock.runAll();
  assert.equal(({}).polluted, undefined);
  assert.equal(({}).isAdmin, undefined);
  assert.equal(Object.prototype.polluted, undefined);
  const net = entry.sections.network;
  assert.equal(net.asn, 15169);
  assert.deepEqual(Object.keys(net).sort(), ['alt', 'asn', 'cidr', 'from', 'holder']);
  assert.equal(net.polluted, undefined);
});

test('an oversized response body is a failed source, not parsed', async () => {
  const huge = '{"ports":[' + '1,'.repeat(1100000) + '1]}';
  const { NXI, clock } = setup([[url.idb, { status: 200, body: huge }]]);
  const entry = NXI.lookup.run({ type: 'ipv4', value: IP });
  await clock.runAll();
  assert.equal(entry.sources.internetdb, 'unavailable');
  assert.equal(NXI.lookup.sectionState(entry, 'exposure'), 'unavailable');
});

test('launch links: hostile values cannot leave the fixed template (encoded path segment, https only)', () => {
  const NXI = loadNXI(FILES);
  for (const v of ['../../evil?x=1#frag', 'javascript:alert(1)', '//evil.example', 'a b<c>"d', '‮']) {
    for (const type of ['ipv4', 'domain', 'sha256']) {
      const href = NXI.links.vt({ type, value: v });
      assert.match(href, /^https:\/\/www\.virustotal\.com\/gui\/(ip-address|domain|file)\/[^/?#]+$/, href);
      const u = new URL(href);
      assert.equal(u.host, 'www.virustotal.com');
    }
    const ip = NXI.links.ipinfo({ type: 'ipv4', value: v });
    assert.equal(new URL(ip).host, 'ipinfo.io');
    assert.doesNotMatch(ip.slice('https://ipinfo.io/'.length), /[/?#]/);
    for (const type of ['ipv4', 'ipv6', 'domain']) {
      const ab = NXI.links.abuseipdb({ type, value: v });
      assert.equal(new URL(ab).host, 'www.abuseipdb.com');
      assert.doesNotMatch(ab.slice('https://www.abuseipdb.com/check/'.length), /[/?#]/);
    }
    assert.equal(NXI.links.abuseipdb({ type: 'sha256', value: v }), null);
    assert.equal(NXI.links.abuseipdb({ type: 'cidr', value: v }), null);
  }
});

test('row buttons (Phase 08c): NXI.links.all keeps every hostile value inside its fixed host and one path segment', () => {
  const NXI = loadNXI(FILES);
  const HOSTS = { vt: 'www.virustotal.com', ipinfo: 'ipinfo.io', abuseipdb: 'www.abuseipdb.com' };
  for (const v of ['../../evil?x=1#frag', 'javascript:alert(1)', '//evil.example', 'a b<c>"d', '‮', '1.2.3.4/../../x']) {
    for (const type of ['ipv4', 'ipv6', 'domain', 'md5', 'sha1', 'sha256', 'cidr']) {
      for (const l of NXI.links.all({ type, value: v })) {
        const u = new URL(l.href);
        assert.equal(u.protocol, 'https:');
        assert.equal(u.host, HOSTS[l.id], l.href);
        assert.equal(u.search + u.hash, '', l.href);
        assert.equal(l.href, NXI.links[l.id]({ type, value: v })); // the same builder as the card footer
      }
    }
  }
});

test('memo wrap: soft for normal pastes, off above NOWRAP_CHARS (2 MiB paste layout, ADR-0021)', () => {
  const NXI = loadNXI(['tlds.js', 'extract.js', 'app.js']);
  assert.equal(NXI.app.memoWrap(0), 'soft');
  assert.equal(NXI.app.memoWrap(NXI.app.NOWRAP_CHARS), 'soft');
  assert.equal(NXI.app.memoWrap(NXI.app.NOWRAP_CHARS + 1), 'off');
  assert.equal(NXI.app.memoWrap(2 * 1024 * 1024), 'off');
  assert.equal(NXI.app.memoWrap(undefined), 'soft');
});

test('inline values stop at VISIBLE_CHARS of text; the rest go behind "more" (long hostile tags)', async () => {
  const tags = Array.from({ length: 50 }, (_, i) => 'tag' + i + HTML);
  const { NXI, clock } = setup([[url.idb, { status: 200, body: { ip: IP, ports: [80], hostnames: [], tags } }]]);
  const ioc = { type: 'ipv4', value: IP };
  const entry = NXI.lookup.run(ioc);
  await clock.runAll();
  const model = plain(NXI.card.buildModel(ioc, entry, { mode: 'raw' }));
  const row = rowOf(sec(model, 'exposure'), 'Tags');
  assert.ok(row.items.join(', ').length <= NXI.card.VISIBLE_CHARS, String(row.items.join(', ').length));
  assert.ok(row.items.length >= 1);
  assert.equal(row.items.length + row.more.length, 50);
});
