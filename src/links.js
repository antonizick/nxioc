// NXI links.js: pure VirusTotal, IPinfo and AbuseIPDB launch-URL builders, and their shared list (spec §2.2, R13, S5, §4.15).
// No DOM access; the value comes only from the extractor's validated IOC and is URL-encoded per path segment.
(function (root) {
  'use strict';
  const NXI = (root.NXI = root.NXI || {});

  const VT = 'https://www.virustotal.com/gui/';
  const HASH_TYPES = { md5: true, sha1: true, sha256: true };

  // encodeURIComponent, but keep ':' literal: it is a valid path character (RFC 3986 pchar), and
  // rdap.org answers 400 to an IPv6 address written with %3A (Phase 04 probe). ADR-0015.
  function encodeSegment(value) {
    return encodeURIComponent(String(value)).replace(/%3A/gi, ':');
  }

  function isIp(ioc) {
    return !!ioc && (ioc.type === 'ipv4' || ioc.type === 'ipv6') && typeof ioc.value === 'string' && ioc.value !== '';
  }

  // VirusTotal GUI page for any IOC type, or null for an unknown type (and for a CIDR: VT has no range page, §4.12).
  function vt(ioc) {
    if (!ioc || typeof ioc.value !== 'string' || ioc.value === '') return null;
    const v = encodeSegment(ioc.value);
    if (isIp(ioc)) return VT + 'ip-address/' + v;
    if (ioc.type === 'domain') return VT + 'domain/' + v;
    if (HASH_TYPES[ioc.type]) return VT + 'file/' + v; // all hash types: ADR-0008 (Proposed, Phase 07 verifies)
    return null;
  }

  // IPinfo page for IP addresses, and the range report for a CIDR; null for domains and hashes (spec §2.2, §4.12).
  // ipinfo.io/ips/<network>/<len> exists only for IPv4 ranges on an octet boundary (/8, /16, /24): every other length
  // and every IPv6 prefix answers 404 with the IPinfo home page (Phase 07a probe of 21 prefixes, Chromium and Brave;
  // docs/NXI_QA.md), so those get no IPinfo button. The CIDR is normalised by NXI.extract.cidrNetwork; its address
  // part is encoded as a segment and "/<digits>" appended.
  const IPINFO_RANGE_LENGTHS = { 8: true, 16: true, 24: true };
  function ipinfo(ioc) {
    if (isIp(ioc)) return 'https://ipinfo.io/' + encodeSegment(ioc.value);
    if (!ioc || ioc.type !== 'cidr' || typeof ioc.value !== 'string') return null;
    const X = NXI.extract;
    const net = X && typeof X.cidrNetwork === 'function' ? X.cidrNetwork(ioc.value) : null;
    const m = /^([0-9.]+)\/(\d{1,2})$/.exec(net || '');
    return m && IPINFO_RANGE_LENGTHS[m[2]] ? 'https://ipinfo.io/ips/' + encodeSegment(m[1]) + '/' + m[2] : null;
  }

  // AbuseIPDB check page (link-out only, ADR-0025): /check/<ip|domain> and /check-block/<network>/<len>. A domain URL
  // is redirected by AbuseIPDB to the report of the address it resolves to. Block pages exist only for IPv4 /24-/31 and
  // the IPv6 prefixes listed here; every other length lands on the AbuseIPDB home page (Phase 08b browser probe,
  // docs/NXI_QA.md), so those get no button. Hashes: AbuseIPDB has no file lookup.
  const ABUSEIPDB_V4_LENGTHS = { 24: true, 25: true, 26: true, 27: true, 28: true, 29: true, 30: true, 31: true };
  const ABUSEIPDB_V6_LENGTHS = { 52: true, 56: true, 64: true, 96: true, 120: true, 127: true };
  function abuseipdb(ioc) {
    const base = 'https://www.abuseipdb.com/';
    if (isIp(ioc)) return base + 'check/' + encodeSegment(ioc.value);
    if (ioc && ioc.type === 'domain' && typeof ioc.value === 'string' && ioc.value !== '') return base + 'check/' + encodeSegment(ioc.value);
    if (!ioc || ioc.type !== 'cidr' || typeof ioc.value !== 'string') return null;
    const X = NXI.extract;
    const net = X && typeof X.cidrNetwork === 'function' ? X.cidrNetwork(ioc.value) : null;
    const m = /^([0-9a-fA-F.:]+)\/(\d{1,3})$/.exec(net || '');
    if (!m) return null;
    const v6 = m[1].indexOf(':') !== -1;
    return (v6 ? ABUSEIPDB_V6_LENGTHS : ABUSEIPDB_V4_LENGTHS)[m[2]] ? base + 'check-block/' + encodeSegment(m[1]) + '/' + m[2] : null;
  }

  // Every launch link an IOC has, in the card footer's order (VirusTotal, IPinfo, AbuseIPDB). The card footer and the
  // row buttons (Phase 08c, ADR-0026) are both built from this one list, so they can never disagree. label is the
  // compact row text, long the site's name (card footer text and accessible names). Empty when no site has a page.
  const SITES = [
    { id: 'vt', label: 'VT', long: 'VirusTotal', build: vt },
    { id: 'ipinfo', label: 'IPinfo', long: 'IPinfo', build: ipinfo },
    { id: 'abuseipdb', label: 'AbuseIPDB', long: 'AbuseIPDB', build: abuseipdb },
  ];
  function all(ioc) {
    const out = [];
    for (const s of SITES) {
      const href = s.build(ioc);
      if (href) out.push({ id: s.id, label: s.label, long: s.long, href: href });
    }
    return out;
  }

  NXI.links = { vt: vt, ipinfo: ipinfo, abuseipdb: abuseipdb, all: all, encodeSegment: encodeSegment };
})(globalThis);
