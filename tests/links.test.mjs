// NXI links.test.mjs: VirusTotal, IPinfo and AbuseIPDB launch-URL builders for every IOC type (spec §2.2, R13, S5).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadNXI } from './helpers.mjs';

const { links } = loadNXI(['links.js']);
const MD5 = 'd41d8cd98f00b204e9800998ecf8427e';
const SHA1 = 'da39a3ee5e6b4b0d3255bfef95601890afd80709';
const SHA256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

test('vt: one URL template per IOC type', () => {
  assert.equal(links.vt({ type: 'ipv4', value: '8.8.8.8' }), 'https://www.virustotal.com/gui/ip-address/8.8.8.8');
  assert.equal(links.vt({ type: 'ipv6', value: '2001:4860:4860::8888' }), 'https://www.virustotal.com/gui/ip-address/2001:4860:4860::8888');
  assert.equal(links.vt({ type: 'domain', value: 'example.com' }), 'https://www.virustotal.com/gui/domain/example.com');
  assert.equal(links.vt({ type: 'md5', value: MD5 }), `https://www.virustotal.com/gui/file/${MD5}`);
  assert.equal(links.vt({ type: 'sha1', value: SHA1 }), `https://www.virustotal.com/gui/file/${SHA1}`);
  assert.equal(links.vt({ type: 'sha256', value: SHA256 }), `https://www.virustotal.com/gui/file/${SHA256}`);
});

test('ipinfo: IPs only, null for domains and hashes', () => {
  assert.equal(links.ipinfo({ type: 'ipv4', value: '1.1.1.1' }), 'https://ipinfo.io/1.1.1.1');
  assert.equal(links.ipinfo({ type: 'ipv6', value: '2001:4860:4860::8888' }), 'https://ipinfo.io/2001:4860:4860::8888');
  assert.equal(links.ipinfo({ type: 'domain', value: 'example.com' }), null);
  for (const [type, value] of [['md5', MD5], ['sha1', SHA1], ['sha256', SHA256]]) assert.equal(links.ipinfo({ type, value }), null);
});

test('values are encoded per path segment; ":" stays literal (ADR-0015)', () => {
  assert.equal(links.vt({ type: 'domain', value: 'a/b?c#d' }), 'https://www.virustotal.com/gui/domain/a%2Fb%3Fc%23d');
  assert.equal(links.encodeSegment('x:y z'), 'x:y%20z');
});

test('unknown or malformed input gives null, never throws', () => {
  for (const bad of [null, undefined, {}, { type: 'url', value: 'x' }, { type: 'ipv4' }, { type: 'ipv4', value: '' }, { type: 'domain', value: 42 }]) {
    assert.equal(links.vt(bad), null);
    assert.equal(links.ipinfo(bad), null);
  }
});

test('abuseipdb: IPs and domains use /check/, hashes and unknown types get null', () => {
  assert.equal(links.abuseipdb({ type: 'ipv4', value: '8.8.8.8' }), 'https://www.abuseipdb.com/check/8.8.8.8');
  assert.equal(links.abuseipdb({ type: 'ipv6', value: '2001:4860:4860::8888' }), 'https://www.abuseipdb.com/check/2001:4860:4860::8888');
  assert.equal(links.abuseipdb({ type: 'domain', value: 'example.com' }), 'https://www.abuseipdb.com/check/example.com');
  for (const [type, value] of [['md5', MD5], ['sha1', SHA1], ['sha256', SHA256], ['url', 'x']]) assert.equal(links.abuseipdb({ type, value }), null);
  for (const bad of [null, undefined, {}, { type: 'ipv4', value: '' }, { type: 'domain', value: 5 }]) assert.equal(links.abuseipdb(bad), null);
});

// Phase 08c (ADR-0026): one ordered list for the card footer and the row buttons.
const { links: L } = loadNXI(['tlds.js', 'extract.js', 'links.js']);
const ids = (ioc) => [...L.all(ioc)].map((l) => l.id);

test('all: footer order VT, IPinfo, AbuseIPDB per type, hrefs from the single builders', () => {
  assert.deepEqual(ids({ type: 'ipv4', value: '8.8.8.8' }), ['vt', 'ipinfo', 'abuseipdb']);
  assert.deepEqual(ids({ type: 'ipv6', value: '2001:4860:4860::8888' }), ['vt', 'ipinfo', 'abuseipdb']);
  assert.deepEqual(ids({ type: 'domain', value: 'example.com' }), ['vt', 'abuseipdb']);
  for (const [type, value] of [['md5', MD5], ['sha1', SHA1], ['sha256', SHA256]]) assert.deepEqual(ids({ type, value }), ['vt']);
  const ip = { type: 'ipv4', value: '8.8.8.8' };
  assert.deepEqual([...L.all(ip)].map((l) => l.href), [L.vt(ip), L.ipinfo(ip), L.abuseipdb(ip)]);
  assert.deepEqual([...L.all(ip)].map((l) => [l.label, l.long]), [['VT', 'VirusTotal'], ['IPinfo', 'IPinfo'], ['AbuseIPDB', 'AbuseIPDB']]);
});

test('all: CIDR lengths follow the verified range pages; reserved IOCs keep their links (R6)', () => {
  assert.deepEqual(ids({ type: 'cidr', value: '198.51.100.0/24' }), ['ipinfo', 'abuseipdb']);
  assert.deepEqual(ids({ type: 'cidr', value: '10.0.0.0/8' }), ['ipinfo']);
  assert.deepEqual(ids({ type: 'cidr', value: '192.0.2.0/28' }), ['abuseipdb']);
  assert.deepEqual(ids({ type: 'cidr', value: '10.0.0.0/12' }), []);
  assert.deepEqual(ids({ type: 'cidr', value: '2001:db8::/64' }), ['abuseipdb']);
  assert.deepEqual(ids({ type: 'cidr', value: '2001:db8::/32' }), []);
  assert.deepEqual(ids({ type: 'ipv4', value: '10.0.0.1', reserved: 'private' }), ['vt', 'ipinfo', 'abuseipdb']);
});

test('all: unknown or malformed input gives an empty list, never throws', () => {
  for (const bad of [null, undefined, {}, { type: 'url', value: 'x' }, { type: 'ipv4', value: '' }]) assert.deepEqual([...L.all(bad)], []);
});
