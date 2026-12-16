// NXI extract.js: pure extraction: refang, match, classify, dedupe, group, defang -> NXI.extract.
// No DOM access; loadable in node:vm. Spec §4.2 R2–R7, §4.12 (CIDR), ADR-0011 (long lists), ADR-0012 (matching rules).
(function (root) {
  'use strict';
  const NXI = (root.NXI = root.NXI || {});

  const MAX_INPUT = 5 * 1024 * 1024; // characters scanned; longer input is truncated with a notice
  const SENTINEL = '\u0001'; // internal stand-in for a refanged dot, so "was defanged" survives as context

  // R3: defang notations understood on input. One pass, case-insensitive.
  const REFANG_RE = /\(\.\)|\{\.\}|\[dot\]|\(dot\)|\{dot\}|\[:\/\/\]|\[:\]|\[at\]|\[@\]|\bhxxp(s?)(?=:|\[:)/gi;
  const HEX32_RE = /[0-9a-f]{32}/i;
  const LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
  const V4_OCTET = '(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9]?[0-9])';
  const IPV4_RE = new RegExp('^' + V4_OCTET + '(?:\\.' + V4_OCTET + '){3}$');
  // A token touching a letter of a space-separated alphabet (e.g. "bücher.de") is part of a word, not an IOC.
  const WORD_ADJ_RE = /[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{M}]/u;
  // Real TLDs that are also common file extensions: need URL, email or defang context (ADR-0012).
  const FILE_EXT_TLDS = new Set(['md', 'zip', 'mov', 'sh', 'py', 'rs', 'so', 'ps', 'pub', 'java', 'pm', 'cab']);
  const HASH_TYPES = { 32: 'md5', 40: 'sha1', 64: 'sha256' };

  function refangWith(input, dot) {
    // "[.]" is by far the most common form; split/join is much cheaper than a replace callback per match.
    const text = input.indexOf('[.]') === -1 ? input : input.split('[.]').join(dot);
    return text.replace(REFANG_RE, function (m, s) {
      if (s !== undefined) return 'http' + s;
      if (m.length === 5 && m.charAt(1) === ':') return '://';
      const c = m.charAt(1).toLowerCase();
      if (c === ':') return ':';
      if (c === 'a' || c === '@') return '@';
      return dot;
    });
  }

  function refang(text) { return refangWith(String(text == null ? '' : text), '.'); }

  function isIPv4(s) { return s.length >= 7 && s.length <= 15 && IPV4_RE.test(s); }

  function v4Number(s) {
    const o = s.split('.').map(Number);
    return ((o[0] << 24) >>> 0) + (o[1] << 16) + (o[2] << 8) + o[3];
  }

  function hexGroups(str, allowV4Tail) {
    if (str === '') return [];
    const parts = str.split(':');
    const out = [];
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (allowV4Tail && i === parts.length - 1 && p.indexOf('.') !== -1) {
        if (!isIPv4(p)) return null;
        const n = v4Number(p);
        out.push(n >>> 16, n & 0xffff);
      } else if (/^[0-9a-f]{1,4}$/i.test(p)) {
        out.push(parseInt(p, 16));
      } else {
        return null;
      }
    }
    return out;
  }

  // Strict IPv6 (R4): 8 groups, or one "::"; optional dotted IPv4 tail; no zone IDs; "::" alone rejected.
  // Returns the 8 16-bit groups, or null.
  function parseIPv6(s) {
    if (s.length < 3 || s.length > 45 || !/^[0-9a-f:.]+$/i.test(s)) return null;
    const dbl = s.indexOf('::');
    if (dbl === -1) {
      const g = hexGroups(s, true);
      return g && g.length === 8 ? g : null;
    }
    if (s.indexOf('::', dbl + 1) !== -1) return null;
    const headStr = s.slice(0, dbl);
    const tailStr = s.slice(dbl + 2);
    if (headStr === '' && tailStr === '') return null;
    const head = hexGroups(headStr, false);
    const tail = hexGroups(tailStr, true);
    if (!head || !tail || head.length + tail.length > 7) return null;
    return head.concat(new Array(8 - head.length - tail.length).fill(0), tail);
  }

  function isIPv6(s) { return parseIPv6(String(s == null ? '' : s)) !== null; }

  function isDomain(s) {
    if (s.length < 4 || s.length > 253) return false;
    const labels = s.split('.');
    if (labels.length < 2) return false;
    for (let i = 0; i < labels.length; i++) if (!LABEL_RE.test(labels[i])) return false;
    const tlds = NXI.TLDS;
    return !!(tlds && tlds.has(labels[labels.length - 1]));
  }

  // R6: reserved ranges, most specific first. classifyIp returns a short label, or null when public or invalid.
  const V4_RANGES = [
    ['255.255.255.255', 32, 'broadcast'],
    ['0.0.0.0', 32, 'unspecified'],
    ['0.0.0.0', 8, 'this network'],
    ['10.0.0.0', 8, 'private (RFC 1918)'],
    ['100.64.0.0', 10, 'CGNAT (RFC 6598)'],
    ['127.0.0.0', 8, 'loopback'],
    ['169.254.0.0', 16, 'link-local'],
    ['172.16.0.0', 12, 'private (RFC 1918)'],
    ['192.0.0.0', 24, 'IETF protocol assignments'],
    ['192.0.2.0', 24, 'documentation'],
    ['192.168.0.0', 16, 'private (RFC 1918)'],
    ['198.18.0.0', 15, 'benchmarking'],
    ['198.51.100.0', 24, 'documentation'],
    ['203.0.113.0', 24, 'documentation'],
    ['224.0.0.0', 4, 'multicast'],
    ['240.0.0.0', 4, 'reserved'],
  ].map(function (r) {
    const mask = r[1] === 0 ? 0 : (0xffffffff << (32 - r[1])) >>> 0;
    return { net: (v4Number(r[0]) & mask) >>> 0, mask: mask, label: r[2] };
  });

  function classifyV4(s) {
    const n = v4Number(s);
    for (let i = 0; i < V4_RANGES.length; i++) {
      if (((n & V4_RANGES[i].mask) >>> 0) === V4_RANGES[i].net) return V4_RANGES[i].label;
    }
    return null;
  }

  function classifyV6(g) {
    let zeros = 0;
    for (let i = 0; i < 7; i++) if (g[i] === 0) zeros++;
    if (zeros === 7 && g[7] === 0) return 'unspecified';
    if (zeros === 7 && g[7] === 1) return 'loopback';
    if (zeros >= 5 && g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0xffff) return 'IPv4-mapped';
    if ((g[0] & 0xfe00) === 0xfc00) return 'unique local';
    if ((g[0] & 0xffc0) === 0xfe80) return 'link-local';
    if ((g[0] & 0xffc0) === 0xfec0) return 'site-local (deprecated)';
    if ((g[0] & 0xff00) === 0xff00) return 'multicast';
    if (g[0] === 0x2001 && g[1] === 0x0db8) return 'documentation';
    return null;
  }

  function classifyIp(value) {
    const s = String(value == null ? '' : value);
    if (isIPv4(s)) return classifyV4(s);
    if (s === '::') return 'unspecified'; // valid address, though extraction ignores a bare "::" in text
    const g = parseIPv6(s);
    return g ? classifyV6(g) : null;
  }

  function hashType(s) {
    const v = String(s == null ? '' : s);
    return /^[0-9a-f]+$/i.test(v) ? HASH_TYPES[v.length] || null : null;
  }

  // ---------------------------------------------------------------- CIDR blocks (§4.12, ADR-0022, ADR-0012 addendum)
  const LEN_RE = /^(?:0|[1-9][0-9]{0,2})$/; // decimal, no leading zero

  const ZERO6 = [0, 0, 0, 0, 0, 0, 0, 0];

  function v4String(n) { return [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.'); }

  // The network of an address/len pair: { family, len, network (canonical string), key, reserved }, or null.
  // address: a valid IPv4 string or IPv6 groups; len: an integer already range-checked by the caller.
  function v4Net(address, len) {
    const mask = len === 0 ? 0 : (0xffffffff << (32 - len)) >>> 0;
    const net = v4String((v4Number(address) & mask) >>> 0);
    return { family: 4, len: len, network: net, key: 'c4:' + net + '/' + len, reserved: classifyV4(net) };
  }
  function v6Net(groups, len) {
    const g = groups.map(function (x, i) {
      const keep = Math.max(0, Math.min(16, len - i * 16));
      return keep === 16 ? x : keep === 0 ? 0 : x & ((0xffff << (16 - keep)) & 0xffff);
    });
    return { family: 6, len: len, network: compress6(g), key: 'c6:' + g.join(':') + '/' + len, reserved: classifyV6(g) };
  }
  // RFC 5952 text form of 8 groups (longest zero run of 2+ groups becomes "::").
  function compress6(g) {
    let best = -1;
    let bestLen = 1;
    for (let i = 0; i < 8; i++) {
      let j = i;
      while (j < 8 && g[j] === 0) j++;
      if (j - i > bestLen) { best = i; bestLen = j - i; }
      if (j > i) i = j - 1;
    }
    const hex = g.map(function (x) { return x.toString(16); });
    if (best === -1) return hex.join(':');
    return hex.slice(0, best).join(':') + '::' + hex.slice(best + bestLen).join(':');
  }

  // A standalone "address/len" string -> network info (see v4Net/v6Net) plus the value to show, or null.
  function parseCidr(value) {
    const s = String(value == null ? '' : value);
    const slash = s.indexOf('/');
    if (slash < 2 || s.indexOf('/', slash + 1) !== -1) return null;
    const addr = s.slice(0, slash);
    const lenStr = s.slice(slash + 1);
    if (!LEN_RE.test(lenStr)) return null;
    const len = Number(lenStr);
    if (isIPv4(addr)) return len <= 32 ? Object.assign(v4Net(addr, len), { value: addr + '/' + len }) : null;
    const g = addr === '::' ? ZERO6 : parseIPv6(addr); // "::" alone is no address, but "::/0" is a network
    return g && len <= 128 ? Object.assign(v6Net(g, len), { value: addr.toLowerCase() + '/' + len }) : null;
  }

  // The normalised network of a CIDR value ("203.0.113.45/24" -> "203.0.113.0/24"), or null. Lookups query this form.
  function cidrNetwork(value) {
    const c = parseCidr(value);
    return c ? c.network + '/' + c.len : null;
  }

  function guessType(value) {
    const h = hashType(value);
    if (h) return h;
    if (value.indexOf('/') !== -1) return 'cidr';
    if (isIPv4(value)) return 'ipv4';
    if (value.indexOf(':') !== -1) return 'ipv6';
    return 'domain';
  }

  // R2: only the last dot is bracketed; IPv6 brackets its last colon; hashes never change. A CIDR defangs its address
  // part by the same rule and keeps "/len" (203.0.113[.]0/24, 2001:4860:[:]/32; §4.12).
  // Accepts an Ioc object, or a value string (type inferred unless given).
  function defang(ioc, type) {
    const isStr = typeof ioc === 'string';
    const value = isStr ? ioc : ioc && ioc.value != null ? String(ioc.value) : '';
    const t = isStr ? type || guessType(value) : ioc && ioc.type;
    if (t === 'md5' || t === 'sha1' || t === 'sha256') return value;
    if (t === 'cidr') {
      const slash = value.lastIndexOf('/');
      if (slash === -1) return value;
      const addr = value.slice(0, slash);
      return defang(addr, addr.indexOf(':') !== -1 ? 'ipv6' : 'ipv4') + value.slice(slash);
    }
    const sep = t === 'ipv6' ? ':' : '.';
    const i = value.lastIndexOf(sep);
    return i === -1 ? value : value.slice(0, i) + '[' + sep + ']' + value.slice(i + 1);
  }

  function truncate(text) {
    if (text.length <= MAX_INPUT) return { text: text, truncated: false };
    let cut = MAX_INPUT;
    const tailStart = MAX_INPUT - 256;
    const ws = text.slice(tailStart, MAX_INPUT).search(/\s\S*$/);
    if (ws !== -1) cut = tailStart + ws;
    return { text: text.slice(0, cut), truncated: true };
  }

  function makeCollector() {
    const seen = new Set();
    const out = { ips: [], cidrs: [], domains: [], hashes: [] };
    return {
      out: out,
      add: function (group, key, ioc) {
        if (seen.has(key)) return;
        seen.add(key);
        out[group].push(ioc);
      },
    };
  }

  function addIPv4(c, value) {
    const ioc = { value: value, type: 'ipv4' };
    const reserved = classifyV4(value);
    if (reserved) ioc.reserved = reserved;
    c.add('ips', '4:' + value, ioc);
  }

  function addIPv6(c, value, groups) {
    const ioc = { value: value, type: 'ipv6' };
    const reserved = classifyV6(groups);
    if (reserved) ioc.reserved = reserved;
    // Dedupe on the expanded form, so 2001:db8::1 and 2001:DB8:0:0:0:0:0:1 are one IOC (first spelling kept).
    c.add('ips', '6:' + groups.join(':'), ioc);
  }

  // A CIDR replaces its bare address: value as written (IPv6 lower-cased), deduped on the normalised network.
  function addCidr(c, info, value) {
    const ioc = { value: value, type: 'cidr' };
    if (info.reserved) ioc.reserved = info.reserved;
    c.add('cidrs', info.key, ioc);
  }

  // The prefix length written right after a token that ends at "/", or -1. The digits must be a valid decimal (no
  // leading zero, at most 3 digits) followed by a boundary: not a token character, not another "/", and not "." + an
  // alphanumeric (so "1.2.3.0/24/" and "1.2.3.0/24.5" are not CIDRs, but "… 1.2.3.0/24." at a sentence end is).
  function prefixAfter(text, end) {
    if (text.charCodeAt(end) !== 47) return -1; // '/'
    let i = end + 1;
    while (i < text.length && i - end <= 4) {
      const code = text.charCodeAt(i);
      if (code < 48 || code > 57) break;
      i++;
    }
    const digits = text.slice(end + 1, i);
    if (!LEN_RE.test(digits)) return -1;
    const next = i < text.length ? text.charCodeAt(i) : 32;
    if (next === 47) return -1;
    if (next === 46) {
      const n2 = i + 1 < text.length ? text.charCodeAt(i + 1) : 32;
      if (n2 < 128 && TOKEN_CHAR[n2] === 1) return -1;
    } else if (next < 128 && TOKEN_CHAR[next]) return -1;
    return Number(digits);
  }

  function handlePart(c, part, corroborated) {
    const p = part.replace(/^[.-]+|[.-]+$/g, '');
    if (!p) return;
    if (isIPv4(p)) { addIPv4(c, p); return; }
    const lower = p.toLowerCase();
    if (isDomain(lower)) {
      const tld = lower.slice(lower.lastIndexOf('.') + 1);
      if (corroborated || !FILE_EXT_TLDS.has(tld)) c.add('domains', 'd:' + lower, { value: lower, type: 'domain' });
      return;
    }
    if (p.indexOf('-') !== -1) {
      // An IPv4 range such as 198.51.100.1-198.51.100.20 yields both ends.
      const subs = p.split('-');
      for (let i = 0; i < subs.length; i++) if (isIPv4(subs[i])) addIPv4(c, subs[i]);
    }
  }

  // Token characters: ASCII letters, digits, '_', '.', ':', '-' and the refang sentinel. Everything else is a boundary.
  // '_' is part of a token so that "exa_mple.com" or "_dmarc.example.com" yields no fragment.
  const TOKEN_CHAR = new Uint8Array(128);
  (function () {
    for (let i = 48; i <= 57; i++) TOKEN_CHAR[i] = 1;
    for (let i = 65; i <= 90; i++) TOKEN_CHAR[i] = 1;
    for (let i = 97; i <= 122; i++) TOKEN_CHAR[i] = 1;
    TOKEN_CHAR[95] = 1; TOKEN_CHAR[46] = 2; TOKEN_CHAR[58] = 2; TOKEN_CHAR[45] = 3; TOKEN_CHAR[1] = 2;
  })();

  // Hashes (R4): a hex piece of exactly 32/40/64 chars between non-alphanumerics; all-digit runs are ignored.
  function scanHashes(c, tok) {
    if (!HEX32_RE.test(tok)) return;
    const pieces = tok.split(/[._:\u0001-]/);
    for (let i = 0; i < pieces.length; i++) {
      const v = pieces[i];
      const type = HASH_TYPES[v.length];
      if (!type || !/^[0-9a-f]+$/i.test(v) || /^[0-9]+$/.test(v)) continue;
      const lower = v.toLowerCase();
      c.add('hashes', 'h:' + lower, { value: lower, type: type });
    }
  }

  function handleToken(c, text, start, end, separators) {
    const tok = text.slice(start, end);
    if (end - start >= 32) scanHashes(c, tok);
    if (!separators) return;
    const before = start > 0 ? text.charAt(start - 1) : '';
    const after = text.charAt(end);
    if (before > '\x7f' && WORD_ADJ_RE.test(before)) return;
    if (after > '\x7f' && WORD_ADJ_RE.test(after)) return;
    const defanged = tok.indexOf(SENTINEL) !== -1;
    const t = defanged ? tok.split(SENTINEL).join('.') : tok;
    const urlHost = start >= 3 && text.slice(start - 3, start) === '://';
    // §4.12: "/len" right after an address is a CIDR, except after a URL host (there it starts a path).
    const len = after === '/' && !urlHost ? prefixAfter(text, end) : -1;

    if (t.indexOf(':') !== -1) {
      let v6 = t.replace(/\.+$/, '');
      if (v6.charAt(v6.length - 1) === ':' && v6.slice(-2) !== '::') v6 = v6.slice(0, -1);
      const g = len !== -1 && v6 === '::' && t === '::' ? ZERO6 : parseIPv6(v6);
      if (g) {
        const lower = v6.toLowerCase();
        if (len !== -1 && len <= 128 && v6 === t) addCidr(c, v6Net(g, len), lower + '/' + len);
        else addIPv6(c, lower, g);
        return;
      }
    }
    const context = defanged || before === '@' || urlHost;
    const parts = t.split(':');
    const last = parts.length - 1;
    for (let i = 0; i < parts.length; i++) {
      if (i === last && len !== -1 && len <= 32) {
        const p = parts[i].replace(/^[.-]+/, '');
        if (isIPv4(p)) { addCidr(c, v4Net(p, len), p + '/' + len); continue; }
      }
      handlePart(c, parts[i], i === 0 ? context : defanged);
    }
  }

  // Single pass over char codes; only tokens with a '.' or ':' (IP/domain) or 32+ chars (hash) are examined.
  function scan(c, text) {
    const n = text.length;
    let start = -1;
    let separators = false;
    for (let i = 0; i <= n; i++) {
      const code = i < n ? text.charCodeAt(i) : 32;
      const kind = code < 128 ? TOKEN_CHAR[code] : 0;
      if (kind) {
        if (start < 0) { start = i; separators = false; }
        if (kind === 2) separators = true;
      } else if (start >= 0) {
        if (separators || i - start >= 32) handleToken(c, text, start, i, separators);
        start = -1;
      }
    }
  }

  // R4/R5, §4.12: returns { ips, cidrs, domains, hashes, total, truncated }; each group in first-appearance order.
  function extract(input) {
    const cut = truncate(String(input == null ? '' : input));
    const text = refangWith(cut.text, SENTINEL);
    const c = makeCollector();
    scan(c, text);
    const out = c.out;
    out.total = out.ips.length + out.cidrs.length + out.domains.length + out.hashes.length;
    out.truncated = cut.truncated;
    return out;
  }

  // The dedupe key extraction uses for an IOC ('4:…', '6:<expanded groups>', 'c4:<network>/<len>',
  // 'c6:<expanded network>/<len>', 'd:…', 'h:…'); null for anything else.
  function iocKey(ioc) {
    const v = ioc && typeof ioc.value === 'string' ? ioc.value : null;
    if (v === null) return null;
    if (ioc.type === 'ipv4') return isIPv4(v) ? '4:' + v : null;
    if (ioc.type === 'ipv6') { const g = parseIPv6(v); return g ? '6:' + g.join(':') : null; }
    if (ioc.type === 'cidr') { const n = parseCidr(v); return n ? n.key : null; }
    if (ioc.type === 'domain') return 'd:' + v.toLowerCase();
    if (HASH_TYPES[v.length] === ioc.type) return 'h:' + v.toLowerCase();
    return null;
  }

  // One standalone value (not prose) -> an IOC object as extraction would make it, or null (ADR-0020 addendum).
  // Used for values that come from somewhere other than the memo, such as card Hostnames and A records (third-party
  // data: validated here, never trusted). Trims whitespace and one trailing root dot; domains and IPv6 lower-cased.
  function classify(value) {
    if (typeof value !== 'string') return null;
    let s = value.trim();
    if (s.length > 2 && s.charAt(s.length - 1) === '.' && s.charAt(s.length - 2) !== '.') s = s.slice(0, -1);
    if (!s || s.length > 253) return null;
    if (isIPv4(s)) {
      const ioc = { value: s, type: 'ipv4' };
      const r = classifyV4(s);
      if (r) ioc.reserved = r;
      return ioc;
    }
    const g = parseIPv6(s);
    if (g) {
      const ioc = { value: s.toLowerCase(), type: 'ipv6' };
      const r = classifyV6(g);
      if (r) ioc.reserved = r;
      return ioc;
    }
    if (s.indexOf('/') !== -1) {
      const n = parseCidr(s);
      if (!n) return null;
      const ioc = { value: n.value, type: 'cidr' };
      if (n.reserved) ioc.reserved = n.reserved;
      return ioc;
    }
    const lower = s.toLowerCase();
    if (isDomain(lower)) return { value: lower, type: 'domain' };
    const h = hashType(s);
    if (h && !/^[0-9]+$/.test(s)) return { value: lower, type: h };
    return null;
  }

  // Copy-all text: one IOC per line in display order (IPs, CIDRs, domains, hashes), in the given mode.
  function format(result, mode) {
    const lines = [];
    ['ips', 'cidrs', 'domains', 'hashes'].forEach(function (g) {
      const list = result && result[g] ? result[g] : [];
      for (let i = 0; i < list.length; i++) lines.push(mode === 'defanged' ? defang(list[i]) : list[i].value);
    });
    return lines.join('\n');
  }

  NXI.extract = {
    MAX_INPUT: MAX_INPUT,
    refang: refang,
    extract: extract,
    classifyIp: classifyIp,
    defang: defang,
    format: format,
    isIPv4: function (s) { return isIPv4(String(s == null ? '' : s)); },
    isIPv6: isIPv6,
    isDomain: function (s) { return isDomain(String(s == null ? '' : s).toLowerCase()); },
    hashType: hashType,
    classify: classify,
    key: iocKey,
    cidrNetwork: cidrNetwork,
  };
})(globalThis);
