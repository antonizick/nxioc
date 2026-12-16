// NXI extract.test.mjs: table-driven tests for src/extract.js (refang, grammar, boundaries, reserved ranges,
// defang, dedupe/grouping, golden sample, fuzz) and the clipboard helpers in src/app.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadNXI } from './helpers.mjs';

const NXI = loadNXI(['tlds.js', 'extract.js']);
const X = NXI.extract;
const plain = (v) => JSON.parse(JSON.stringify(v));
const values = (text) => {
  const r = X.extract(text);
  return plain({ ips: r.ips.map((i) => i.value), domains: r.domains.map((i) => i.value), hashes: r.hashes.map((i) => i.value) });
};
const all = (text) => { const v = values(text); return [...v.ips, ...plain(X.extract(text).cidrs.map((i) => i.value)), ...v.domains, ...v.hashes]; };

const MD5 = 'd41d8cd98f00b204e9800998ecf8427e';
const SHA1 = 'da39a3ee5e6b4b0d3255bfef95601890afd80709';
const SHA256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

// [input, expected list of all values in display order]
const CASES = [
  // IPv4 positive
  ['8.8.8.8', ['8.8.8.8']],
  ['0.0.0.0', ['0.0.0.0']],
  ['255.255.255.255', ['255.255.255.255']],
  ['ip=203.0.113.9;', ['203.0.113.9']],
  ['(1.1.1.1)', ['1.1.1.1']],
  ['"9.9.9.9"', ['9.9.9.9']],
  ['8.8.8.8.', ['8.8.8.8']],
  ['8.8.8.8:53', ['8.8.8.8']],
  ['10.0.0.1/24', ['10.0.0.1/24']], // a CIDR since Phase 07a (§4.12); more CIDR cases in cidr.test.mjs
  ['src:192.0.2.1 dst:198.51.100.2', ['192.0.2.1', '198.51.100.2']],
  ['198.51.100.1-198.51.100.20', ['198.51.100.1', '198.51.100.20']],
  ['line one\n203.0.113.5\nline three', ['203.0.113.5']],
  // IPv4 negative
  ['01.2.3.4', []],
  ['1.2.3.04', []],
  ['256.1.1.1', []],
  ['1.2.3', []],
  ['1.2.3.4.5', []],
  ['v1.2.3.4', []],
  ['1.2.3.4a', []],
  ['1.3.6.1.4.1.311', []],
  ['2024.12.15', []],
  ['999.999.999.999', []],
  // IPv6 positive
  ['2001:4860:4860::8888', ['2001:4860:4860::8888']],
  ['2001:db8:0:0:0:0:0:1', ['2001:db8:0:0:0:0:0:1']],
  ['::1', ['::1']],
  ['fe80::1%eth0', ['fe80::1']],
  ['[2001:db8::1]:443', ['2001:db8::1']],
  ['::ffff:192.0.2.1', ['::ffff:192.0.2.1']],
  ['2001:DB8::ABCD', ['2001:db8::abcd']],
  ['2001:db8::/32', ['2001:db8::/32']],
  ['addr 2001:db8::5.', ['2001:db8::5']],
  ['addr fe80::2: up', ['fe80::2']],
  // IPv6 negative
  ['::', []],
  ['12:30:45', []],
  ['00:1a:2b:3c:4d:5e', []],
  ['1:2:3:4:5:6:7', []],
  ['1:2:3:4:5:6:7:8:9', []],
  ['1::2::3', []],
  ['12345::1', []],
  ['std::vector', []],
  ['1:2:3:4:5:6:7::8', []],
  ['::ffff:999.1.1.1', []],
  // Domains positive
  ['example.com', ['example.com']],
  ['Visit WWW.Example.COM today', ['www.example.com']],
  ['example.com.', ['example.com']],
  ['a-b.example.org', ['a-b.example.org']],
  ['https://login.example.net:8443/path?q=1', ['login.example.net']],
  ['mailto:soc@example.com', ['example.com']],
  ['user@mail.example.org', ['mail.example.org']],
  ['xn--bcher-kva.example', []],
  ['xn--bcher-kva.com', ['xn--bcher-kva.com']],
  ['<a href="http://example.org/">', ['example.org']],
  ['dns.google', ['dns.google']],
  // Domains negative
  ['readme.md', []],
  ['file.exe', []],
  ['archive.zip', []],
  ['script.sh and app.py', []],
  ['example.notarealtld', []],
  ['-example.com-', ['example.com']],
  ['exa_mple.com', []],
  ['_dmarc.example.com', []],
  ['bücher.de', []],
  ['localhost', []],
  ['a..example.com', []],
  [`${'g'.repeat(64)}.com`, []],
  [`${'g'.repeat(63)}.com`, [`${'g'.repeat(63)}.com`]],
  ['-bad-.example.com', []],
  // File-extension TLDs with corroborating context
  ['hxxp://payload.zip/x', ['payload.zip']],
  ['evil[.]zip', ['evil.zip']],
  ['user@notes.md', ['notes.md']],
  ['https://docs.rs/', ['docs.rs']],
  // Refanging (R3)
  ['8[.]8[.]8[.]8 and 1[.]2[.]3', ['8.8.8.8']],
  ['198.51.100(.)7', ['198.51.100.7']],
  ['198.51.100{.}8', ['198.51.100.8']],
  ['evil[dot]example[dot]net', ['evil.example.net']],
  ['evil(dot)example(DOT)org', ['evil.example.org']],
  ['evil{dot}example{dot}com', ['evil.example.com']],
  ['hxxp://example.com', ['example.com']],
  ['HXXPS://example.org', ['example.org']],
  ['hxxps[://]bad.example.net', ['bad.example.net']],
  ['2001[:]db8::7', ['2001:db8::7']],
  ['admin[at]example.com', ['example.com']],
  ['admin[@]example.net', ['example.net']],
  // Hashes
  [MD5, [MD5]],
  [SHA1, [SHA1]],
  [SHA256, [SHA256]],
  [SHA256.toUpperCase(), [SHA256]],
  [`md5:${MD5}`, [MD5]],
  [`sha256=${SHA256};`, [SHA256]],
  [`sample_${MD5}.bin`, [MD5]],
  [MD5.slice(0, 31), []],
  [MD5 + 'a', []],
  [SHA256 + '00', []],
  ['1'.repeat(32), []],
  [`x${MD5}`, []],
  [`${MD5}g`, []],
  ['g'.repeat(32), []],
];

test(`table: ${CASES.length} extraction cases`, () => {
  for (const [input, expected] of CASES) assert.deepEqual(all(input), expected, JSON.stringify(input));
});

test('types are classified', () => {
  const r = plain(X.extract(`8.8.8.8 ::1 example.com ${MD5} ${SHA1} ${SHA256}`));
  assert.deepEqual(r.ips.map((i) => i.type), ['ipv4', 'ipv6']);
  assert.deepEqual(r.domains.map((i) => i.type), ['domain']);
  assert.deepEqual(r.hashes.map((i) => i.type), ['md5', 'sha1', 'sha256']);
  assert.equal(r.total, 6);
  assert.equal(r.truncated, false);
});

test('refang() rewrites every R3 form on a copy', () => {
  const pairs = [
    ['a[.]b', 'a.b'], ['a(.)b', 'a.b'], ['a{.}b', 'a.b'], ['a[dot]b', 'a.b'], ['a(dot)b', 'a.b'], ['a[DOT]b', 'a.b'],
    ['hxxp://x', 'http://x'], ['hXXps://x', 'https://x'], ['a[:]b', 'a:b'], ['u[at]x', 'u@x'], ['u[@]x', 'u@x'],
    ['hxxps[://]x', 'https://x'], ['hxxpd', 'hxxpd'], ['', ''],
  ];
  for (const [i, o] of pairs) assert.equal(X.refang(i), o, i);
  const original = 'evil[.]example[.]com';
  X.extract(original);
  assert.equal(original, 'evil[.]example[.]com');
});

test('de-duplication is case-insensitive and keeps first appearance', () => {
  const v = values('EXAMPLE.com example.COM 8.8.8.8 8.8.8.8 2001:DB8::1 2001:db8:0:0:0:0:0:1 ' + MD5.toUpperCase() + ' ' + MD5);
  assert.deepEqual(v, { ips: ['8.8.8.8', '2001:db8::1'], domains: ['example.com'], hashes: [MD5] });
});

test('grouping order is IPs, domains, hashes; first-appearance order inside each', () => {
  const v = values(`${MD5} b.example.com 9.9.9.9 a.example.com 1.1.1.1 ${SHA1}`);
  assert.deepEqual(v, { ips: ['9.9.9.9', '1.1.1.1'], domains: ['b.example.com', 'a.example.com'], hashes: [MD5, SHA1] });
  assert.equal(X.format(X.extract(`${MD5} b.example.com 9.9.9.9`), 'raw'), `9.9.9.9\nb.example.com\n${MD5}`);
});

const RESERVED = [
  ['10.0.0.0', 'private (RFC 1918)'], ['10.255.255.255', 'private (RFC 1918)'], ['9.255.255.255', null], ['11.0.0.0', null],
  ['172.16.0.0', 'private (RFC 1918)'], ['172.31.255.255', 'private (RFC 1918)'], ['172.15.255.255', null], ['172.32.0.0', null],
  ['192.168.0.1', 'private (RFC 1918)'], ['192.169.0.1', null],
  ['127.0.0.1', 'loopback'], ['169.254.1.1', 'link-local'], ['169.253.1.1', null],
  ['100.64.0.0', 'CGNAT (RFC 6598)'], ['100.127.255.255', 'CGNAT (RFC 6598)'], ['100.63.255.255', null], ['100.128.0.0', null],
  ['192.0.2.1', 'documentation'], ['198.51.100.1', 'documentation'], ['203.0.113.1', 'documentation'], ['203.0.114.1', null],
  ['192.0.0.8', 'IETF protocol assignments'], ['198.18.0.1', 'benchmarking'], ['198.20.0.1', null],
  ['224.0.0.1', 'multicast'], ['239.255.255.255', 'multicast'], ['223.255.255.255', null],
  ['240.0.0.1', 'reserved'], ['255.255.255.255', 'broadcast'], ['0.0.0.0', 'unspecified'], ['0.1.2.3', 'this network'],
  ['8.8.8.8', null], ['1.1.1.1', null],
  ['::', 'unspecified'], ['::1', 'loopback'], ['fc00::1', 'unique local'], ['fdff::1', 'unique local'], ['fe00::1', null],
  ['fe80::1', 'link-local'], ['febf::1', 'link-local'], ['fec0::1', 'site-local (deprecated)'], ['ff02::1', 'multicast'],
  ['2001:db8::1', 'documentation'], ['2001:db9::1', null], ['::ffff:8.8.8.8', 'IPv4-mapped'],
  ['2001:4860:4860::8888', null], ['2606:4700:4700::1111', null],
  ['not an ip', null], ['', null], [null, null],
];

test(`classifyIp: ${RESERVED.length} reserved ranges and public neighbours`, () => {
  for (const [ip, label] of RESERVED) assert.equal(X.classifyIp(ip), label, String(ip));
});

test('extracted IPs carry the reserved label only when reserved', () => {
  const r = plain(X.extract('10.1.2.3 8.8.8.8 fe80::9'));
  assert.deepEqual(r.ips, [
    { value: '10.1.2.3', type: 'ipv4', reserved: 'private (RFC 1918)' },
    { value: '8.8.8.8', type: 'ipv4' },
    { value: 'fe80::9', type: 'ipv6', reserved: 'link-local' },
  ]);
});

test('defang: last dot for IPv4 and domains, last colon for IPv6, hashes unchanged', () => {
  const cases = [
    [{ value: '198.51.100.7', type: 'ipv4' }, '198.51.100[.]7'],
    [{ value: 'evil.example.com', type: 'domain' }, 'evil.example[.]com'],
    [{ value: '2001:db8::1', type: 'ipv6' }, '2001:db8:[:]1'],
    [{ value: '::ffff:192.0.2.1', type: 'ipv6' }, '::ffff[:]192.0.2.1'],
    [{ value: MD5, type: 'md5' }, MD5],
    [{ value: SHA1, type: 'sha1' }, SHA1],
    [{ value: SHA256, type: 'sha256' }, SHA256],
    ['example.org', 'example[.]org'],
    ['8.8.8.8', '8.8.8[.]8'],
    ['fe80::1', 'fe80:[:]1'],
    [MD5, MD5],
  ];
  for (const [input, out] of cases) assert.equal(X.defang(input), out, JSON.stringify(input));
  // Defanged output refangs back to the raw value.
  for (const [input] of cases) {
    const raw = typeof input === 'string' ? input : input.value;
    assert.equal(X.refang(X.defang(input)), raw);
  }
});

test('format: defanged mode, one per line', () => {
  const r = X.extract(`198.51.100.7 example.com ${MD5}`);
  assert.equal(X.format(r, 'defanged'), `198.51.100[.]7\nexample[.]com\n${MD5}`);
  assert.equal(X.format(null, 'raw'), '');
});

test('golden: samples/NXI_mixed-sample.txt', () => {
  const text = readFileSync(new URL('../samples/NXI_mixed-sample.txt', import.meta.url), 'utf8');
  const r = plain(X.extract(text));
  assert.deepEqual(r.ips, [
    { value: '10.20.30.40', type: 'ipv4', reserved: 'private (RFC 1918)' },
    { value: '8.8.8.8', type: 'ipv4' },
    { value: '1.1.1.1', type: 'ipv4' },
    { value: '9.9.9.9', type: 'ipv4' },
    { value: '2001:4860:4860::8888', type: 'ipv6' },
    { value: '198.51.100.7', type: 'ipv4', reserved: 'documentation' },
    { value: '203.0.113.45', type: 'ipv4', reserved: 'documentation' },
    { value: '192.0.2.10', type: 'ipv4', reserved: 'documentation' },
    { value: '192.168.1.10', type: 'ipv4', reserved: 'private (RFC 1918)' },
    { value: '172.16.5.4', type: 'ipv4', reserved: 'private (RFC 1918)' },
    { value: '100.64.0.12', type: 'ipv4', reserved: 'CGNAT (RFC 6598)' },
    { value: '127.0.0.1', type: 'ipv4', reserved: 'loopback' },
    { value: '169.254.10.20', type: 'ipv4', reserved: 'link-local' },
    { value: 'fe80::1', type: 'ipv6', reserved: 'link-local' },
    { value: '2001:db8::1', type: 'ipv6', reserved: 'documentation' },
    { value: '171.25.193.25', type: 'ipv4' },
  ]);
  assert.deepEqual(r.cidrs, [{ value: '198.51.100.0/24', type: 'cidr', reserved: 'documentation' }]); // Phase 07a
  assert.deepEqual(r.domains.map((d) => d.value), [
    'dns.google', 'example.com', 'login.example.org', 'mail.example.net', 'evil.example.net', 'cdn.evil.example.net',
  ]);
  assert.deepEqual(r.hashes, [
    { value: MD5, type: 'md5' }, { value: SHA1, type: 'sha1' }, { value: SHA256, type: 'sha256' },
  ]);
  assert.equal(r.total, 26);
  assert.equal(X.format(X.extract(text), 'defanged').split('\n')[5], '198.51.100[.]7');
});

test('truncates input beyond MAX_INPUT and reports it', () => {
  const big = '8.8.8.8 ' + 'x '.repeat(X.MAX_INPUT / 2) + ' 1.1.1.1';
  const r = X.extract(big);
  assert.equal(r.truncated, true);
  assert.deepEqual(plain(r.ips.map((i) => i.value)), ['8.8.8.8']);
});

test('never throws: non-strings, emoji, RTL, binary-looking text', () => {
  const inputs = [undefined, null, 42, {}, [], '🙂🔥 evil.example.com 🙂', 'שלום 8.8.8.8 مرحبا', '\u0000\u0001￿\ud800', '[.]'.repeat(1000), ':'.repeat(5000), '.'.repeat(5000)];
  for (const i of inputs) assert.doesNotThrow(() => X.extract(i), String(i));
  assert.deepEqual(all('🙂🔥 evil.example.com 🙂'), ['evil.example.com']);
  assert.deepEqual(all('שלום 8.8.8.8 مرحبا'), ['8.8.8.8']);
});

test('fuzz: 1,000 random byte strings do not throw', () => {
  let seed = 0x5eed;
  const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const alphabet = '0123456789abcdefABCDEF.:-[]()@/x \n\u0001ü';
  for (let i = 0; i < 1000; i++) {
    const len = Math.floor(rnd() * 400);
    let s = '';
    for (let j = 0; j < len; j++) s += rnd() < 0.5 ? String.fromCharCode(Math.floor(rnd() * 65536)) : alphabet[Math.floor(rnd() * alphabet.length)];
    const r = X.extract(s);
    assert.equal(r.total, r.ips.length + r.cidrs.length + r.domains.length + r.hashes.length);
  }
});

test('performance: 2 MB mixed text under 250 ms (median of 5)', () => {
  const words = 'the attacker used readme.md version 1.2.3.4.5 at 12:30:45 then beaconed to'.split(' ');
  const parts = [];
  let len = 0;
  let k = 0;
  while (len < 2 * 1024 * 1024) {
    k++;
    const w = k % 25 === 0 ? `203.0.113.${k % 256}` : k % 40 === 0 ? `host${k % 3000}[.]example[.]com` : k % 200 === 0 ? SHA256 : words[k % words.length];
    parts.push(w);
    len += w.length + 1;
  }
  const text = parts.join(' ');
  const times = [];
  for (let i = 0; i < 5; i++) { const t0 = performance.now(); X.extract(text); times.push(performance.now() - t0); }
  times.sort((a, b) => a - b);
  // R7's 250 ms budget is for the reference machine; shared CI runners get a looser guard against regressions.
  const budget = process.env.CI ? 750 : 250;
  assert.ok(times[2] < budget, `median ${times[2].toFixed(1)} ms (budget ${budget} ms)`);
});

// Clipboard helpers (src/app.js) with fake navigator/document objects.
function fakeDoc(execResult) {
  const calls = [];
  const body = { children: [], appendChild(n) { this.children.push(n); }, removeChild(n) { this.children = this.children.filter((c) => c !== n); } };
  const doc = {
    body,
    activeElement: { focus() { calls.push('refocus'); } },
    createElement(tag) { return { tag, value: '', className: '', attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, select() { calls.push('select'); } }; },
    execCommand(cmd) { calls.push(cmd + ':' + body.children[0].value); if (execResult instanceof Error) throw execResult; return execResult; },
  };
  return { doc, calls };
}

test('copyText uses navigator.clipboard when it resolves', async () => {
  const app = loadNXI(['tlds.js', 'extract.js', 'app.js']).app;
  const written = [];
  const { doc, calls } = fakeDoc(true);
  const ok = await app.copyText('a\nb', { navigator: { clipboard: { writeText: async (t) => { written.push(t); } } }, document: doc });
  assert.equal(ok, true);
  assert.deepEqual(written, ['a\nb']);
  assert.deepEqual(calls, []);
});

test('copyText falls back to execCommand when the clipboard API rejects or is missing', async () => {
  const app = loadNXI(['tlds.js', 'extract.js', 'app.js']).app;
  const a = fakeDoc(true);
  assert.equal(await app.copyText('x', { navigator: { clipboard: { writeText: () => Promise.reject(new Error('denied')) } }, document: a.doc }), true);
  assert.deepEqual(a.calls, ['select', 'copy:x', 'refocus']);
  assert.equal(a.doc.body.children.length, 0, 'temporary textarea removed');
  const b = fakeDoc(true);
  assert.equal(await app.copyText('y', { navigator: {}, document: b.doc }), true);
  assert.deepEqual(b.calls, ['select', 'copy:y', 'refocus']);
  const c = fakeDoc(false);
  assert.equal(await app.copyText('z', { navigator: {}, document: c.doc }), false);
  const d = fakeDoc(new Error('blocked'));
  assert.equal(await app.copyText('w', { navigator: { clipboard: { writeText() { throw new Error('sync'); } } }, document: d.doc }), false);
  assert.equal(d.doc.body.children.length, 0);
  assert.equal(await app.copyText('v', { navigator: {}, document: null }), false);
});
