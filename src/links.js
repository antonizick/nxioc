// NXI links.js: pure VirusTotal and IPinfo launch-URL builders (spec §2.2, R13, S5).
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

  // VirusTotal GUI page for any IOC type, or null for an unknown type.
  function vt(ioc) {
    if (!ioc || typeof ioc.value !== 'string' || ioc.value === '') return null;
    const v = encodeSegment(ioc.value);
    if (isIp(ioc)) return VT + 'ip-address/' + v;
    if (ioc.type === 'domain') return VT + 'domain/' + v;
    if (HASH_TYPES[ioc.type]) return VT + 'file/' + v; // all hash types: ADR-0008 (Proposed, Phase 07 verifies)
    return null;
  }

  // IPinfo page for IP addresses; null for domains and hashes (spec §2.2).
  function ipinfo(ioc) {
    return isIp(ioc) ? 'https://ipinfo.io/' + encodeSegment(ioc.value) : null;
  }

  NXI.links = { vt: vt, ipinfo: ipinfo, encodeSegment: encodeSegment };
})(globalThis);
