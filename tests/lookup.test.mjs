// NXI lookup.test.mjs: normalisers against captured fixtures, queue (sequential, gap, timeout, prioritise), cache replay,
// domain -> IP chain, skip rules, failure states and the indicators rule. Fake fetch and a virtual clock; no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadNXI } from './helpers.mjs';

const fx = (name) => JSON.parse(readFileSync(new URL(`fixtures/${name}.json`, import.meta.url), 'utf8'));
const plain = (v) => JSON.parse(JSON.stringify(v));
const NOW = Date.parse('2026-12-15T19:52:00Z');
const SHA256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

// ---------------------------------------------------------------- virtual clock + fake fetch
function fakeClock() {
  let now = 0;
  let seq = 0;
  const timers = [];
  const flush = async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setImmediate(r)); };
  return {
    now: () => now,
    setTimeout(fn, ms) { const id = ++seq; timers.push({ id, at: now + (ms || 0), fn }); return id; },
    clearTimeout(id) { const i = timers.findIndex((t) => t.id === id); if (i !== -1) timers.splice(i, 1); },
    // Run timers in time order until nothing is left (or a limit), flushing promise jobs in between.
    async runAll(limit = 10000, partial = false) {
      for (let n = 0; n < limit; n++) {
        await flush();
        if (timers.length === 0) return;
        timers.sort((a, b) => a.at - b.at || a.id - b.id);
        const t = timers.shift();
        now = Math.max(now, t.at);
        t.fn();
      }
      await flush();
      if (!partial) throw new Error('clock limit');
    },
  };
}

// routes: [ [RegExp|string, { status, body } | 'network' | 'hang' | fn(url)] ]. Unmatched URLs answer 'network'.
function fakeFetch(clock, routes, latency = 40) {
  const log = [];
  let inFlight = 0;
  let maxInFlight = 0;
  const fetch = (url, init) => {
    log.push({ url, init, at: clock.now() });
    inFlight++;
    maxInFlight = Math.max(maxInFlight, inFlight);
    const route = routes.find(([m]) => (typeof m === 'string' ? url === m : m.test(url)));
    let answer = route ? route[1] : 'network';
    if (typeof answer === 'function') answer = answer(url);
    return new Promise((resolve, reject) => {
      const done = (fn) => { inFlight--; fn(); };
      if (answer === 'hang') {
        init.signal.addEventListener('abort', () => done(() => reject(new Error('AbortError'))));
        return;
      }
      clock.setTimeout(() => {
        if (answer === 'network') return done(() => reject(new TypeError('Failed to fetch')));
        const text = typeof answer.body === 'string' ? answer.body : JSON.stringify(answer.body);
        done(() => resolve({ status: answer.status, text: async () => text }));
      }, latency);
    });
  };
  return { fetch, log, stats: () => ({ maxInFlight }) };
}

function setup(routes, latency) {
  const clock = fakeClock();
  const ff = fakeFetch(clock, routes, latency);
  const NXI = loadNXI(['tlds.js', 'extract.js', 'links.js', 'lookup.js'], {
    fetch: ff.fetch, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout, AbortController,
  });
  return { NXI, L: NXI.lookup, clock, ff };
}

const ok = (name) => ({ status: 200, body: fx(name) });
const IP_ROUTES = (ip, suffix = ip) => [
  [`https://rdap.org/ip/${ip}`, ok(`rdap-ip-${suffix}`)],
  [`https://stat.ripe.net/data/prefix-overview/data.json?resource=${ip}`, ok(`ripe-prefix-${suffix}`)],
  [`https://stat.ripe.net/data/rir/data.json?resource=${ip}&lod=2`, ok(`ripe-rir-${suffix}`)],
];

// ---------------------------------------------------------------- normalisers vs fixtures
test('rdapIp: ARIN, RIPE, APNIC and IPv6 fixtures', () => {
  const { L } = setup([]);
  assert.deepEqual(plain(L.normalize.rdapIp(fx('rdap-ip-8.8.8.8'))), {
    network: { org: 'Google LLC', handle: 'NET-8-8-8-0-2', name: 'GOGL', cidr: '8.8.8.0/24', range: '8.8.8.0 - 8.8.8.255', allocation: 'DIRECT ALLOCATION' },
  });
  const ripe = plain(L.normalize.rdapIp(fx('rdap-ip-193.0.6.139')));
  assert.equal(ripe.network.org, 'Reseaux IP Europeens Network Coordination Centre (RIPE NCC)', 'registrant of kind org beats the -MNT individual');
  assert.equal(ripe.network.cidr, '193.0.0.0/21');
  assert.deepEqual(ripe.location, { cc: 'NL' });
  const apnic = plain(L.normalize.rdapIp(fx('rdap-ip-1.1.1.1')));
  assert.equal(apnic.network.org, 'APNIC Research and Development');
  assert.equal(apnic.network.allocation, 'ASSIGNED PORTABLE');
  assert.deepEqual(apnic.location, { cc: 'AU' });
  const v6 = plain(L.normalize.rdapIp(fx('rdap-ip-2001.4860.4860..8888')));
  assert.equal(v6.network.cidr, '2001:4860::/32');
  assert.equal(v6.network.name, 'GOOGLE-IPV6');
});

test('rdapDomain: registrar, dates, age, status, nameservers; ccTLD without dates', () => {
  const { L } = setup([]);
  assert.deepEqual(plain(L.normalize.rdapDomain(fx('rdap-domain-example.com'), NOW)), {
    domain: {
      registrar: 'RESERVED-Internet Assigned Numbers Authority', created: '1995-08-14T04:00:00Z', expires: '2027-08-13T04:00:00Z',
      ageDays: Math.floor((NOW - Date.parse('1995-08-14T04:00:00Z')) / 86400000),
      status: ['client delete prohibited', 'client transfer prohibited', 'client update prohibited'],
      nameservers: ['elliott.ns.cloudflare.com', 'hera.ns.cloudflare.com'],
    },
  });
  const uk = plain(L.normalize.rdapDomain(fx('rdap-domain-nic.uk'), NOW)).domain;
  assert.equal(uk.registrar, 'Nominet UK');
  assert.equal(uk.created, undefined, 'Nominet publishes no registration event: no age is invented');
  assert.equal(uk.ageDays, undefined);
  assert.equal(uk.nameservers[0], 'dns1.nic.uk');
  // rdap.org's 404 body for .de has no domain data
  assert.equal(L.normalize.rdapDomain(fx('rdap-domain-denic.de'), NOW), null);
});

test('ripePrefix and ripeRir (lod=2) for three RIRs', () => {
  const { L } = setup([]);
  assert.deepEqual(plain(L.normalize.ripePrefix(fx('ripe-prefix-8.8.8.8'))), { network: { asn: 15169, holder: 'GOOGLE - Google LLC', cidr: '8.8.8.0/24' } });
  assert.equal(L.normalize.ripePrefix(fx('ripe-prefix-193.0.6.139')).network.asn, 3333);
  assert.equal(L.normalize.ripePrefix(fx('ripe-prefix-1.1.1.1')).network.asn, 13335);
  assert.deepEqual(plain(L.normalize.ripeRir(fx('ripe-rir-8.8.8.8'))), { network: { rir: 'ARIN', allocation: 'ALLOCATED' }, location: { cc: 'US' } });
  assert.deepEqual(plain(L.normalize.ripeRir(fx('ripe-rir-193.0.6.139'))), { network: { rir: 'RIPE NCC', allocation: 'ALLOCATED' }, location: { cc: 'NL' } });
  assert.deepEqual(plain(L.normalize.ripeRir(fx('ripe-rir-1.1.1.1'))), { network: { rir: 'APNIC', allocation: 'ASSIGNED' }, location: { cc: 'AU' } });
});

test('internetdb: data, tor exit, no-data and rate-limit bodies', () => {
  const { L } = setup([]);
  assert.deepEqual(plain(L.normalize.internetdb(fx('internetdb-8.8.8.8'))), {
    exposure: { ports: [53, 443], hostnames: ['dns.google', 'indus.capgemini.com'], cpes: [], tags: ['pqc'], vulnCount: 0 },
  });
  assert.deepEqual(plain(L.normalize.internetdb(fx('internetdb-tor')).exposure.tags), ['pqc', 'tor', 'self-signed']);
  assert.equal(L.normalize.internetdb(fx('internetdb-404')), null);
  assert.equal(L.normalize.internetdb(fx('internetdb-429')), null);
});

test('ipinfo, dnsAnswer and hashlookup', () => {
  const { L } = setup([]);
  assert.deepEqual(plain(L.normalize.ipinfo(fx('ipinfo-8.8.8.8'))), {
    location: { city: 'Mountain View', region: 'California', cc: 'US' }, network: { asn: 15169, holder: 'Google LLC' },
  });
  assert.equal(L.normalize.ipinfo({ ip: '10.0.0.1', bogon: true }), null);
  assert.deepEqual(plain(L.normalize.dnsAnswer(fx('dns-a-example.com'), 'A')), { nxdomain: false, records: ['104.20.23.154', '172.66.147.243'] });
  assert.deepEqual(plain(L.normalize.dnsAnswer(fx('dns-mx-example.com'), 'MX')), { nxdomain: false, records: [], nullMx: true });
  assert.deepEqual(plain(L.normalize.dnsAnswer(fx('dns-ns-example.com'), 'NS')), { nxdomain: false, records: ['elliott.ns.cloudflare.com', 'hera.ns.cloudflare.com'] });
  assert.deepEqual(plain(L.normalize.dnsAnswer(fx('dns-a-nxdomain'), 'A')), { nxdomain: true, records: [] });
  assert.equal(L.normalize.dnsAnswer({ Status: 2 }, 'A'), null, 'SERVFAIL is unavailable, not empty');
  assert.deepEqual(plain(L.normalize.dnsAnswer({ Status: 0, Answer: [{ type: 15, data: '10 mail.example.com.' }, { type: 5, data: 'x.' }] }, 'MX')).records, ['mail.example.com']);
  for (const f of ['hashlookup-md5-empty', 'hashlookup-sha1-empty', 'hashlookup-sha256-empty']) {
    assert.deepEqual(plain(L.normalize.hashlookup(fx(f))), {
      hash: { known: true, filename: './usr/lib/python3/dist-packages/zzzeeksphinx-1.0.20.egg-info/requires.txt', source: 'nsrl_legacy', size: 0, trust: 100 },
    });
  }
  assert.equal(L.normalize.hashlookup(fx('hashlookup-notfound')), null);
});

test('normalisers never throw on malformed input', () => {
  const { L } = setup([]);
  const junk = [null, undefined, 0, 'x', [], {}, { data: null }, { data: { asns: 'x', rirs: [null] } }, { entities: [null, { roles: 'x', vcardArray: 5 }] },
    { events: [{ eventAction: 'registration', eventDate: 'not a date' }] }, { cidr0_cidrs: [{ v4prefix: 1 }] }, { Status: '0', Answer: [null, 5] },
    { ports: 'x', tags: [1, null, 'TOR'], vulns: {} }, { org: 12345, country: 'USA' }, { MD5: 'x', FileSize: 'big' }];
  for (const [name, fn] of Object.entries(L.normalize)) for (const j of junk) assert.doesNotThrow(() => fn(j, 'A'), `${name}(${JSON.stringify(j)})`);
  assert.equal(L.normalize.rdapDomain({ events: [{ eventAction: 'registration', eventDate: 'not a date' }] }, NOW), null);
  assert.deepEqual(plain(L.normalize.internetdb({ ports: 'x', tags: [1, null, 'TOR'], vulns: {} })).exposure.tags, ['1', 'tor']);
});

test('flag: regional indicators from a two-letter code, else empty', () => {
  const { L } = setup([]);
  assert.equal(L.flag('US'), '\u{1F1FA}\u{1F1F8}');
  assert.equal(L.flag('nl'), '\u{1F1F3}\u{1F1F1}');
  for (const bad of ['', 'USA', 'U1', null, 7]) assert.equal(L.flag(bad), '');
});

// ---------------------------------------------------------------- indicators rule (R12, ADR-0014)
test('indicators: gray, amber and red cases from real tag values', () => {
  const { L } = setup([]);
  const ind = (exposure, extra = {}) => plain(L.indicators({ exposure, ...extra }));
  assert.deepEqual(plain(L.indicators({})), { level: 'gray', reasons: [] });
  assert.deepEqual(ind({ noData: true }), { level: 'gray', reasons: [] });
  assert.deepEqual(ind(L.normalize.internetdb(fx('internetdb-8.8.8.8')).exposure), { level: 'gray', reasons: ['2 ports'] }, 'pqc is not a signal');
  assert.deepEqual(ind(L.normalize.internetdb(fx('internetdb-tor')).exposure), { level: 'red', reasons: ['tor', 'self-signed', '3 ports'] });
  assert.deepEqual(ind({ tags: ['cdn'], ports: [80] }), { level: 'amber', reasons: ['cdn', '1 port'] });
  assert.deepEqual(ind({ tags: [], ports: [1, 2, 3, 4, 5] }), { level: 'amber', reasons: ['5 ports'] });
  assert.deepEqual(ind({ tags: [], ports: [1, 2, 3, 4] }), { level: 'gray', reasons: ['4 ports'] });
  assert.deepEqual(ind({ tags: [], ports: [], vulnCount: 2 }), { level: 'red', reasons: ['2 CVEs'] });
  for (const t of ['tor', 'vpn', 'proxy', 'malware', 'c2', 'compromised', 'doublepulsar']) assert.equal(ind({ tags: [t] }).level, 'red', t);
  for (const t of ['cloud', 'hosting', 'self-signed', 'starttls', 'cdn', 'database', 'honeypot', 'scanner']) assert.equal(ind({ tags: [t] }).level, 'amber', t);
  // domains use the resolved IP's exposure
  assert.equal(plain(L.indicators({ domain: {}, resolved: { sections: { exposure: { tags: ['vpn'] } } } })).level, 'red');
  // hashes: CIRCL known-file is informational, never red
  assert.deepEqual(plain(L.indicators({ hash: { known: true } })), { level: 'gray', reasons: ['known file (CIRCL hashlookup)'] });
  assert.deepEqual(plain(L.indicators({ hash: { known: false } })), { level: 'gray', reasons: [] });
  for (const r of ind({ tags: ['tor', 'cloud'], ports: [1], vulnCount: 1 }).reasons) assert.doesNotMatch(r, /virustotal|score/i);
});

// ---------------------------------------------------------------- pipeline: IP
const ALL_8888 = [
  ...IP_ROUTES('8.8.8.8'),
  ['https://internetdb.shodan.io/8.8.8.8', ok('internetdb-8.8.8.8')],
  ['https://ipinfo.io/8.8.8.8/json', ok('ipinfo-8.8.8.8')],
];

test('IP pipeline: five sources, strictly sequential with the gap, fetch options per R8', async () => {
  const { L, clock, ff } = setup(ALL_8888);
  const updates = [];
  const entry = L.run({ type: 'ipv4', value: '8.8.8.8' }, (e) => updates.push(e.status));
  assert.equal(entry.status, 'loading');
  assert.equal(updates.length, 1, 'onUpdate runs synchronously once');
  await clock.runAll();
  assert.equal(entry.status, 'done');
  assert.deepEqual(ff.log.map((r) => r.url), [
    'https://rdap.org/ip/8.8.8.8', 'https://stat.ripe.net/data/prefix-overview/data.json?resource=8.8.8.8',
    'https://stat.ripe.net/data/rir/data.json?resource=8.8.8.8&lod=2', 'https://internetdb.shodan.io/8.8.8.8', 'https://ipinfo.io/8.8.8.8/json',
  ]);
  assert.equal(ff.stats().maxInFlight, 1);
  assert.equal(L._stats().maxInFlight, 1);
  for (let i = 1; i < ff.log.length; i++) assert.ok(ff.log[i].at - ff.log[i - 1].at >= 40 + 250, `gap before request ${i}`);
  const init = ff.log[0].init;
  assert.equal(init.credentials, 'omit');
  assert.equal(init.referrerPolicy, 'no-referrer');
  assert.equal(init.mode, 'cors');
  assert.equal(init.cache, 'default');
  assert.equal(init.headers, undefined, 'no custom headers (no preflight, no keys)');
  assert.deepEqual(plain(entry.sources), { 'rdap-ip': 'ok', 'ripe-prefix': 'ok', 'ripe-rir': 'ok', internetdb: 'ok', ipinfo: 'ok' });
  const s = plain(entry.sections);
  assert.equal(s.network.asn, 15169);
  assert.equal(s.network.from.asn, 'ripe-prefix');
  assert.equal(s.network.org, 'Google LLC');
  assert.equal(s.network.allocation, 'DIRECT ALLOCATION');
  assert.deepEqual(s.network.alt.allocation, [{ value: 'ALLOCATED', source: 'ripe-rir' }], 'disagreement kept with its source');
  assert.deepEqual(s.network.alt.holder, [{ value: 'Google LLC', source: 'ipinfo' }]);
  assert.deepEqual([s.location.cc, s.location.flag, s.location.city, s.location.region], ['US', '\u{1F1FA}\u{1F1F8}', 'Mountain View', 'California']);
  assert.equal(s.location.from.city, 'ipinfo');
  assert.equal(updates.at(-1), 'done');
  assert.equal(updates.length, 6, 'one initial call plus one per source');
  assert.equal(L.sectionState(entry, 'exposure'), 'ready');
});

test('cache replay makes zero new fetches and calls onUpdate synchronously', async () => {
  const { L, clock, ff } = setup(ALL_8888);
  L.run({ type: 'ipv4', value: '8.8.8.8' });
  await clock.runAll();
  const before = ff.log.length;
  let seen = null;
  const again = L.run({ type: 'ipv4', value: '8.8.8.8' }, (e) => { seen = e; });
  assert.ok(seen && seen.status === 'done', 'replayed synchronously');
  assert.equal(again, seen);
  await clock.runAll();
  assert.equal(ff.log.length, before);
});

test('failures: network/CORS error, non-2xx, bad JSON, timeout are unavailable; the queue continues', async () => {
  const { L, clock, ff } = setup([
    ['https://rdap.org/ip/8.8.8.8', 'network'],
    ['https://stat.ripe.net/data/prefix-overview/data.json?resource=8.8.8.8', { status: 500, body: 'oops' }],
    ['https://stat.ripe.net/data/rir/data.json?resource=8.8.8.8&lod=2', { status: 200, body: '{not json' }],
    ['https://internetdb.shodan.io/8.8.8.8', 'hang'],
    ['https://ipinfo.io/8.8.8.8/json', ok('ipinfo-8.8.8.8')],
  ]);
  const entry = L.run({ type: 'ipv4', value: '8.8.8.8' }, () => { throw new Error('consumer bug'); });
  await clock.runAll();
  assert.equal(entry.status, 'done');
  assert.deepEqual(plain(entry.sources), { 'rdap-ip': 'unavailable', 'ripe-prefix': 'unavailable', 'ripe-rir': 'unavailable', internetdb: 'unavailable', ipinfo: 'ok' });
  assert.equal(ff.log.length, 5, 'every source was still tried');
  assert.ok(ff.log[4].at - ff.log[3].at >= 8000, 'the hanging request was cut at the 8 s timeout');
  assert.equal(L.sectionState(entry, 'exposure'), 'unavailable');
  assert.equal(L.sectionState(entry, 'location'), 'ready');
});

test('ipinfo 401/403/429 are hidden; InternetDB 404 is empty "no data"; InternetDB 429 unavailable', async () => {
  for (const code of [401, 403, 429]) {
    const { L, clock } = setup([...IP_ROUTES('8.8.8.8'), ['https://internetdb.shodan.io/8.8.8.8', { status: 404, body: fx('internetdb-404') }],
      ['https://ipinfo.io/8.8.8.8/json', { status: code, body: { error: 'x' } }]]);
    const e = L.run({ type: 'ipv4', value: '8.8.8.8' });
    await clock.runAll();
    assert.equal(e.sources.ipinfo, 'hidden', String(code));
    assert.equal(e.sources.internetdb, 'empty');
    assert.deepEqual(plain(e.sections.exposure), { from: { noData: 'internetdb' }, alt: {}, noData: true });
    assert.equal(e.sections.location.city, undefined, 'no city without ipinfo (R11)');
  }
  const { L, clock } = setup([['https://internetdb.shodan.io/8.8.8.8', { status: 429, body: fx('internetdb-429') }]]);
  const e = L.run({ type: 'ipv4', value: '8.8.8.8' });
  await clock.runAll();
  assert.equal(e.sources.internetdb, 'unavailable');
});

test('prioritize: a click on another IOC moves its requests to the front', async () => {
  const { L, clock, ff } = setup([]);
  L.run({ type: 'ipv4', value: '8.8.8.8' });
  L.run({ type: 'ipv4', value: '1.1.1.1' }); // enqueued before the first request starts
  await clock.runAll();
  const order = ff.log.map((r) => (r.url.includes('1.1.1.1') ? 'B' : 'A')).join('');
  assert.equal(order, 'BBBBBAAAAA');
  const { L: L2, clock: c2, ff: f2 } = setup([], 40);
  L2.run({ type: 'ipv4', value: '8.8.8.8' });
  await c2.runAll(1, true); // let the first request start
  L2.run({ type: 'sha256', value: SHA256 });
  await c2.runAll();
  assert.ok(f2.log[1].url.startsWith('https://hashlookup.circl.lu/'), 'the new IOC goes next, after the one in flight');
  assert.equal(f2.stats().maxInFlight, 1);
});

// ---------------------------------------------------------------- pipeline: domain, hash, skips
test('domain pipeline: A -> MX -> NS -> RDAP, then the first public A record through the IP pipeline', async () => {
  const ip = '104.20.23.154';
  const { L, clock, ff } = setup([
    ['https://dns.google/resolve?name=example.com&type=A', ok('dns-a-example.com')],
    ['https://dns.google/resolve?name=example.com&type=MX', ok('dns-mx-example.com')],
    ['https://dns.google/resolve?name=example.com&type=NS', ok('dns-ns-example.com')],
    ['https://rdap.org/domain/example.com', ok('rdap-domain-example.com')],
    [`https://rdap.org/ip/${ip}`, ok('rdap-ip-8.8.8.8')],
    [new RegExp(`internetdb\\.shodan\\.io/${ip.replace(/\./g, '\\.')}$`), { status: 200, body: { ip, ports: [80, 443], tags: ['cdn'], hostnames: [], cpes: [], vulns: [] } }],
  ]);
  let last;
  const entry = L.run({ type: 'domain', value: 'example.com' }, (e) => { last = e; });
  await clock.runAll();
  assert.deepEqual(ff.log.map((r) => r.url).slice(0, 4), [
    'https://dns.google/resolve?name=example.com&type=A', 'https://dns.google/resolve?name=example.com&type=MX',
    'https://dns.google/resolve?name=example.com&type=NS', 'https://rdap.org/domain/example.com',
  ]);
  assert.equal(ff.log.length, 9);
  assert.ok(ff.log.slice(4).every((r) => r.url.includes(ip)));
  assert.equal(entry.status, 'done');
  assert.equal(last, entry);
  const d = plain(entry.sections.domain);
  assert.deepEqual([d.a, d.ns, d.nullMx, d.registrar], [['104.20.23.154', '172.66.147.243'], ['elliott.ns.cloudflare.com', 'hera.ns.cloudflare.com'], true, 'RESERVED-Internet Assigned Numbers Authority']);
  assert.equal(entry.sections.resolved.ip, ip);
  assert.equal(entry.sections.resolved.status, 'done');
  assert.equal(entry.sections.resolved.sources.internetdb, 'ok');
  assert.deepEqual(plain(L.indicators(entry.sections)), { level: 'amber', reasons: ['cdn', '2 ports'] });
  // the resolved IP is cached on its own too
  const before = ff.log.length;
  L.run({ type: 'ipv4', value: ip });
  await clock.runAll();
  assert.equal(ff.log.length, before);
});

test('domain pipeline: NXDOMAIN and a reserved A record never chain into the IP pipeline', async () => {
  const a = setup([['https://dns.google/resolve?name=nx.example.org&type=A', ok('dns-a-nxdomain')]]);
  const e1 = a.L.run({ type: 'domain', value: 'nx.example.org' });
  await a.clock.runAll();
  assert.equal(a.ff.log.length, 4);
  assert.equal(e1.sources['dns-a'], 'empty');
  assert.equal(e1.sections.domain.nxdomain, true);
  assert.equal(e1.sections.resolved, undefined);
  const b = setup([['https://dns.google/resolve?name=intranet.example.org&type=A', { status: 200, body: { Status: 0, Answer: [{ type: 1, data: '10.1.2.3' }] } }]]);
  const e2 = b.L.run({ type: 'domain', value: 'intranet.example.org' });
  await b.clock.runAll();
  assert.equal(b.ff.log.length, 4, 'no request for the private address');
  assert.deepEqual([e2.sections.resolved.ip, e2.sections.resolved.skipped, e2.sections.resolved.reserved], ['10.1.2.3', 'reserved', 'private (RFC 1918)']);
  assert.equal(e2.status, 'done');
});

test('hash pipeline: hashlookup per type; 404 is "not known"; a CORS block is unavailable', async () => {
  const { L, clock, ff } = setup([
    [`https://hashlookup.circl.lu/lookup/sha256/${SHA256}`, ok('hashlookup-sha256-empty')],
    ['https://hashlookup.circl.lu/lookup/md5/d41d8cd98f00b204e9800998ecf8427e', 'network'],
    [/sha1\/0{40}$/, { status: 404, body: { message: 'Non existing SHA-1' } }],
  ]);
  const k = L.run({ type: 'sha256', value: SHA256 });
  const c = L.run({ type: 'md5', value: 'd41d8cd98f00b204e9800998ecf8427e' });
  const n = L.run({ type: 'sha1', value: '0'.repeat(40) });
  await clock.runAll();
  assert.equal(ff.log.length, 3);
  assert.equal(k.sections.hash.known, true);
  assert.equal(c.sources.hashlookup, 'unavailable');
  assert.equal(L.sectionState(c, 'hash'), 'unavailable');
  assert.equal(n.sources.hashlookup, 'empty');
  assert.equal(n.sections.hash.known, false);
});

test('reserved IPs, Live lookups OFF and invalid values make no request', async () => {
  const { L, clock, ff } = setup(ALL_8888);
  const seen = [];
  const cases = [
    [{ type: 'ipv4', value: '192.168.1.10', reserved: 'private (RFC 1918)' }, undefined, 'reserved'],
    [{ type: 'ipv4', value: '127.0.0.1' }, undefined, 'reserved'],
    [{ type: 'ipv6', value: 'fe80::1' }, undefined, 'reserved'],
    [{ type: 'ipv4', value: '8.8.8.8' }, { live: false }, 'live-off'],
    [{ type: 'ipv4', value: '8.8.8.8/../x' }, undefined, 'invalid'],
    [{ type: 'domain', value: 'evil.example/../../x' }, undefined, 'invalid'],
    [{ type: 'url', value: 'https://example.com' }, undefined, 'invalid'],
    [null, undefined, 'invalid'],
  ];
  for (const [ioc, opts, reason] of cases) {
    const e = L.run(ioc, (x) => seen.push(x.skipped), opts);
    assert.equal(e.status, 'done');
    assert.equal(e.skipped, reason, JSON.stringify(ioc));
  }
  await clock.runAll();
  assert.equal(ff.log.length, 0);
  assert.equal(seen.length, cases.length);
  // live-off is not cached: switching it on later does the lookup
  L.run({ type: 'ipv4', value: '8.8.8.8' });
  await clock.runAll();
  assert.equal(ff.log.length, 5);
});

test('abortPending (Live lookups switched OFF mid-load) drops queued requests and forgets unfinished entries', async () => {
  const { L, clock, ff } = setup(ALL_8888);
  let last;
  L.run({ type: 'ipv4', value: '8.8.8.8' }, (e) => { last = e; });
  await clock.runAll(3, true);
  L.abortPending();
  await clock.runAll();
  assert.ok(ff.log.length <= 2, `requests after abort: ${ff.log.length}`);
  assert.equal(last.cancelled, true);
  assert.equal(L._stats().cached, 0);
  assert.equal(L._stats().queued, 0);
});

test('_stats exposes queue length and request count without logging', async () => {
  const { L, clock } = setup(ALL_8888);
  L.run({ type: 'ipv4', value: '8.8.8.8' });
  assert.equal(L._stats().queued, 5);
  await clock.runAll();
  assert.deepEqual(plain(L._stats()), { queued: 0, inFlight: 0, requests: 5, maxInFlight: 1, cached: 1 });
});
