// NXI lookup.js: keyless lookup engine: source table, sequential queue, session cache, pure normalisers, indicators rule.
// No DOM access. The only file allowed to call fetch( (S3); requests happen only through run(): on click, or for a
// listed IP, CIDR or domain from the auto-research scheduler below (prefetch, §4.13 amends S2; ADR-0024).
(function (root) {
  'use strict';
  const NXI = (root.NXI = root.NXI || {});

  const config = { gapMs: 250, timeoutMs: 8000, maxResponseChars: 2000000, settleMs: 1000 }; // R8; size cap: Phase 07 (ADR-0021)
  // Auto-research (ADR-0024): the pause between background IOCs is clamped to at least MIN_DELAY_MS; a value that is not
  // a finite number falls back to DEFAULT_DELAY_MS. settleMs (above) is the quiet time after the last list change.
  const DEFAULT_DELAY_MS = 5000;
  const MIN_DELAY_MS = 1000;
  const PREFETCH_TYPES = ['ipv4', 'ipv6', 'cidr', 'domain']; // hashes stay click-only (ADR-0024 #2)
  const DAY_MS = 86400000;

  // ---------------------------------------------------------------- small pure helpers
  function obj(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : null; }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function str(v) {
    if (typeof v === 'number' && isFinite(v)) return String(v);
    if (typeof v !== 'string') return null;
    const t = v.trim();
    return t === '' ? null : t;
  }
  function num(v) {
    if (typeof v === 'string' && /^\s*\d+\s*$/.test(v)) v = Number(v);
    return typeof v === 'number' && isFinite(v) ? v : null;
  }
  function host(v) {
    const s = str(v);
    if (!s) return null;
    const h = s.replace(/\.$/, '').toLowerCase();
    return h === '' ? null : h;
  }
  function date(v) {
    const s = str(v);
    return s && isFinite(Date.parse(s)) ? s : null;
  }
  // First-seen order; a Set keeps a hostile 10,000-element array linear (Phase 07).
  function uniq(list) {
    const seen = new Set();
    const out = [];
    for (let i = 0; i < list.length; i++) {
      const v = list[i];
      if (v === null || seen.has(v)) continue;
      seen.add(v);
      out.push(v);
    }
    return out;
  }
  // Drop null fields; return null when nothing is left, so an empty response never looks like data.
  function compact(o) {
    const out = {};
    let n = 0;
    Object.keys(o).forEach(function (k) {
      const v = o[k];
      if (v === null || v === undefined || (Array.isArray(v) && v.length === 0)) return;
      out[k] = v;
      n++;
    });
    return n ? out : null;
  }
  function asnNumber(v) {
    if (typeof v === 'string') { const m = /^\s*(?:AS)?(\d+)\s*$/i.exec(v); return m ? Number(m[1]) : null; }
    return num(v);
  }

  // R11: regional-indicator flag from an ISO 3166 alpha-2 code, or '' (no image assets, never a guess).
  function flag(cc) {
    if (typeof cc !== 'string' || !/^[A-Za-z]{2}$/.test(cc)) return '';
    const up = cc.toUpperCase();
    return String.fromCodePoint(0x1f1e6 + up.charCodeAt(0) - 65, 0x1f1e6 + up.charCodeAt(1) - 65);
  }

  // ---------------------------------------------------------------- RDAP helpers (defensive: any shape may be missing)
  function vcardProp(entity, name) {
    const vc = arr(obj(entity) && entity.vcardArray);
    const props = arr(vc[1]);
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (!Array.isArray(p) || p[0] !== name) continue;
      if (typeof p[3] === 'string') return str(p[3]);
      if (Array.isArray(p[3])) return str(p[3].filter(function (x) { return typeof x === 'string' && x; }).join(' '));
    }
    return null;
  }
  // Depth-first walk over entities and their nested entities.
  function eachEntity(list, fn, depth) {
    if ((depth || 0) > 4) return;
    arr(list).forEach(function (e) {
      if (!obj(e)) return;
      fn(e);
      eachEntity(e.entities, fn, (depth || 0) + 1);
    });
  }
  function entityByRole(json, role, preferKind) {
    let best = null;
    let fallback = null;
    eachEntity(json.entities, function (e) {
      if (arr(e.roles).indexOf(role) === -1) return;
      const name = vcardProp(e, 'fn') || vcardProp(e, 'org');
      if (!name) return;
      if (preferKind && !best && vcardProp(e, 'kind') === preferKind) best = name;
      if (!fallback) fallback = name;
    });
    return best || fallback;
  }
  function rdapEvent(json, action) {
    const ev = arr(json.events);
    for (let i = 0; i < ev.length; i++) if (obj(ev[i]) && ev[i].eventAction === action) return date(ev[i].eventDate);
    return null;
  }
  function rdapCidrs(json) {
    return uniq(arr(json.cidr0_cidrs).map(function (c) {
      if (!obj(c)) return null;
      const p = str(c.v4prefix) || str(c.v6prefix);
      const len = num(c.length);
      return p && len !== null ? p + '/' + len : null;
    }));
  }

  // ---------------------------------------------------------------- pure normalisers: source JSON -> section fields
  // Each returns { <section>: { field: value } } with only fields the source really returned, or null.
  const normalize = {
    rdapIp: function (json) {
      if (!obj(json)) return null;
      const start = str(json.startAddress);
      const end = str(json.endAddress);
      const cidrs = rdapCidrs(json);
      const network = compact({
        asn: asnNumber(arr(json.arin_originas0_originautnums)[0]),
        org: entityByRole(json, 'registrant', 'org'),
        handle: str(json.handle),
        name: str(json.name),
        cidr: cidrs.length ? cidrs.join(', ') : null,
        range: start && end ? start + ' - ' + end : null,
        allocation: str(json.type),
      });
      const cc = str(json.country);
      const location = cc && /^[A-Za-z]{2}$/.test(cc) ? { cc: cc.toUpperCase() } : null;
      return network || location ? compact({ network: network, location: location }) : null;
    },

    rdapDomain: function (json, now) {
      if (!obj(json)) return null;
      const created = rdapEvent(json, 'registration');
      const t = typeof now === 'number' ? now : Date.now();
      const domain = compact({
        registrar: entityByRole(json, 'registrar'),
        created: created,
        expires: rdapEvent(json, 'expiration'),
        ageDays: created ? Math.floor((t - Date.parse(created)) / DAY_MS) : null,
        status: uniq(arr(json.status).map(str)),
        nameservers: uniq(arr(json.nameservers).map(function (n) { return obj(n) ? host(n.ldhName) : null; })),
      });
      return domain ? { domain: domain } : null;
    },

    ripePrefix: function (json) {
      const data = obj(json) && obj(json.data);
      if (!data) return null;
      const first = obj(arr(data.asns)[0]) || {};
      const network = compact({ asn: asnNumber(first.asn), holder: str(first.holder), cidr: str(data.resource) });
      return network ? { network: network } : null;
    },

    ripeRir: function (json) {
      const data = obj(json) && obj(json.data);
      const r = data && obj(arr(data.rirs)[0]);
      if (!r) return null;
      const cc = str(r.country);
      return compact({
        network: compact({ rir: str(r.rir), allocation: str(r.status) }),
        location: cc && /^[A-Za-z]{2}$/.test(cc) ? { cc: cc.toUpperCase() } : null,
      });
    },

    internetdb: function (json) {
      if (!obj(json) || (json.ports === undefined && json.tags === undefined && json.hostnames === undefined)) return null;
      return {
        exposure: {
          ports: uniq(arr(json.ports).map(num)).sort(function (a, b) { return a - b; }),
          hostnames: uniq(arr(json.hostnames).map(host)),
          cpes: uniq(arr(json.cpes).map(str)),
          tags: uniq(arr(json.tags).map(function (t) { const s = str(t); return s ? s.toLowerCase() : null; })),
          vulnCount: arr(json.vulns).filter(function (v) { return str(v); }).length,
        },
      };
    },

    ipinfo: function (json) {
      if (!obj(json) || json.bogon === true) return null;
      const cc = str(json.country);
      const org = str(json.org);
      const m = org ? /^AS(\d+)\s+(.+)$/.exec(org) : null;
      return compact({
        location: compact({ city: str(json.city), region: str(json.region), cc: cc && /^[A-Za-z]{2}$/.test(cc) ? cc.toUpperCase() : null }),
        network: compact({ asn: m ? Number(m[1]) : null, holder: m ? m[2] : org }),
      });
    },

    // Google DoH JSON for one record type. Status 3 = NXDOMAIN; any other non-zero status = unavailable (null).
    dnsAnswer: function (json, type) {
      if (!obj(json)) return null;
      const status = num(json.Status);
      if (status === 3) return { nxdomain: true, records: [] };
      if (status !== 0) return null;
      const code = { A: 1, NS: 2, MX: 15 }[type];
      const out = { nxdomain: false, records: [] };
      arr(json.Answer).forEach(function (a) {
        if (!obj(a) || a.type !== code) return;
        const data = str(a.data);
        if (!data) return;
        if (type === 'A') { if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(data)) out.records.push(data); return; }
        if (type === 'MX') {
          const target = data.split(/\s+/).pop();
          if (target === '.') { out.nullMx = true; return; } // RFC 7505 null MX: the domain accepts no mail
          if (host(target)) out.records.push(host(target));
          return;
        }
        if (host(data)) out.records.push(host(data));
      });
      out.records = uniq(out.records);
      return out;
    },

    hashlookup: function (json) {
      if (!obj(json) || !(json.MD5 || json['SHA-1'] || json['SHA-256'])) return null;
      return {
        hash: compact({
          known: true,
          filename: str(json.FileName),
          source: str(json.db) || str(json.source),
          size: num(json.FileSize),
          trust: num(json['hashlookup:trust']),
        }),
      };
    },
  };

  // ---------------------------------------------------------------- source table (URL templates per spec §2.1)
  function enc(v) { return NXI.links && NXI.links.encodeSegment ? NXI.links.encodeSegment(v) : encodeURIComponent(v).replace(/%3A/gi, ':'); }
  // A source URL's resource for an IP or a CIDR. A CIDR is queried as its normalised network (203.0.113.45/24 ->
  // 203.0.113.0/24) with a literal "/": rdap.org answers 400 to %2F (§4.12, as ADR-0015 for ":"). The address part is
  // encoded as usual and "/<digits>" comes from the validated value, so nothing else can reach the URL unencoded.
  function resource(v, type) {
    if (type !== 'cidr') return enc(v);
    const X = NXI.extract;
    const net = X && typeof X.cidrNetwork === 'function' ? X.cidrNetwork(v) : null;
    const m = /^(.+)\/(\d{1,3})$/.exec(net || '');
    return m ? enc(m[1]) + '/' + m[2] : enc(v);
  }
  function is2xx(s) { return s >= 200 && s < 300; }
  const UNAVAILABLE = { state: 'unavailable' };
  function plain(fields) { return fields ? { state: 'ok', fields: fields } : UNAVAILABLE; }
  function dnsParse(type, key) {
    return function (json, status) {
      if (!is2xx(status)) return UNAVAILABLE;
      const r = normalize.dnsAnswer(json, type);
      if (!r) return UNAVAILABLE;
      const fields = {};
      fields[key] = r.records;
      if (r.nxdomain) fields.nxdomain = true;
      if (r.nullMx) fields.nullMx = true;
      const out = { state: r.records.length ? 'ok' : 'empty', fields: { domain: compact(fields) || {} } };
      if (type === 'A' && r.records.length) out.resolve = r.records[0];
      return out;
    };
  }
  const IP = ['ipv4', 'ipv6'];
  const IP_NET = ['ipv4', 'ipv6', 'cidr']; // registry sources also answer for a prefix; InternetDB and ipinfo do not
  const HASHES = ['md5', 'sha1', 'sha256'];
  const SOURCES = [
    { id: 'rdap-ip', label: 'RDAP (rdap.org)', appliesTo: IP_NET,
      url: function (v, type) { return 'https://rdap.org/ip/' + resource(v, type); },
      parse: function (json, status) { return is2xx(status) ? plain(normalize.rdapIp(json)) : UNAVAILABLE; } },
    { id: 'ripe-prefix', label: 'RIPEstat prefix overview', appliesTo: IP_NET,
      url: function (v, type) { return 'https://stat.ripe.net/data/prefix-overview/data.json?resource=' + resource(v, type); },
      parse: function (json, status) { return is2xx(status) ? plain(normalize.ripePrefix(json)) : UNAVAILABLE; } },
    { id: 'ripe-rir', label: 'RIPEstat RIR', appliesTo: IP_NET,
      url: function (v, type) { return 'https://stat.ripe.net/data/rir/data.json?resource=' + resource(v, type) + '&lod=2'; }, // lod=2: ADR-0015
      parse: function (json, status) { return is2xx(status) ? plain(normalize.ripeRir(json)) : UNAVAILABLE; } },
    { id: 'internetdb', label: 'Shodan InternetDB', appliesTo: IP,
      url: function (v) { return 'https://internetdb.shodan.io/' + enc(v); },
      parse: function (json, status) {
        if (status === 404) return { state: 'empty', fields: { exposure: { noData: true } } }; // R9: valid "no data"
        return is2xx(status) ? plain(normalize.internetdb(json)) : UNAVAILABLE;
      } },
    { id: 'ipinfo', label: 'ipinfo.io', appliesTo: IP,
      url: function (v) { return 'https://ipinfo.io/' + enc(v) + '/json'; },
      parse: function (json, status) {
        if (status === 401 || status === 403 || status === 429) return { state: 'hidden' }; // R9
        if (!is2xx(status)) return UNAVAILABLE;
        const f = normalize.ipinfo(json);
        return f ? { state: 'ok', fields: f } : (obj(json) ? { state: 'empty' } : UNAVAILABLE);
      } },
    { id: 'dns-a', label: 'Google DNS (A)', appliesTo: ['domain'],
      url: function (v) { return 'https://dns.google/resolve?name=' + enc(v) + '&type=A'; }, parse: dnsParse('A', 'a') },
    { id: 'dns-mx', label: 'Google DNS (MX)', appliesTo: ['domain'],
      url: function (v) { return 'https://dns.google/resolve?name=' + enc(v) + '&type=MX'; }, parse: dnsParse('MX', 'mx') },
    { id: 'dns-ns', label: 'Google DNS (NS)', appliesTo: ['domain'],
      url: function (v) { return 'https://dns.google/resolve?name=' + enc(v) + '&type=NS'; }, parse: dnsParse('NS', 'ns') },
    { id: 'rdap-domain', label: 'RDAP (rdap.org)', appliesTo: ['domain'],
      url: function (v) { return 'https://rdap.org/domain/' + enc(v); },
      parse: function (json, status) { return is2xx(status) ? plain(normalize.rdapDomain(json)) : UNAVAILABLE; } },
    { id: 'hashlookup', label: 'CIRCL hashlookup', appliesTo: HASHES,
      url: function (v, type) { return 'https://hashlookup.circl.lu/lookup/' + type + '/' + enc(v); },
      parse: function (json, status) {
        if (status === 404) return { state: 'empty', fields: { hash: { known: false } } };
        return is2xx(status) ? plain(normalize.hashlookup(json)) : UNAVAILABLE;
      } },
  ];
  function sourcesFor(type) { return SOURCES.filter(function (s) { return s.appliesTo.indexOf(type) !== -1; }); }

  // Which sources feed which card section (for sectionState and Phase 05).
  const SECTION_SOURCES = {
    location: ['rdap-ip', 'ripe-rir', 'ipinfo'],
    network: ['rdap-ip', 'ripe-prefix', 'ripe-rir', 'ipinfo'],
    exposure: ['internetdb'],
    domain: ['dns-a', 'dns-mx', 'dns-ns', 'rdap-domain'],
    hash: ['hashlookup'],
  };

  // ---------------------------------------------------------------- indicators rule (R12, ADR-0014)
  const RED_TAGS = ['tor', 'vpn', 'proxy', 'malware', 'c2', 'compromised', 'doublepulsar'];
  const IGNORED_TAGS = ['pqc'];
  const RANK = { gray: 0, amber: 1, red: 2 };
  const MAX_TAG_REASONS = 6; // more tags than this collapse into "+N more tags" (the level still counts every tag)
  function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }

  function indicators(sections) {
    const s = obj(sections) || {};
    const resolved = obj(s.resolved);
    const exp = obj(s.exposure) || (resolved && obj(resolved.sections) && obj(resolved.sections.exposure));
    if (!exp) {
      if (obj(s.hash) && s.hash.known === true) return { level: 'gray', reasons: ['known file (CIRCL hashlookup)'] };
      return { level: 'gray', reasons: [] };
    }
    if (exp.noData) return { level: 'gray', reasons: [] };
    let level = 'gray';
    const red = [];
    const other = [];
    function raise(l) { if (RANK[l] > RANK[level]) level = l; }
    arr(exp.tags).forEach(function (t) {
      const tag = typeof t === 'string' ? t.toLowerCase() : null;
      if (!tag || IGNORED_TAGS.indexOf(tag) !== -1) return;
      if (RED_TAGS.indexOf(tag) !== -1) { raise('red'); red.push(tag); } else { raise('amber'); other.push(tag); }
    });
    const tags = red.concat(other);
    const reasons = tags.length > MAX_TAG_REASONS
      ? tags.slice(0, MAX_TAG_REASONS).concat(['+' + (tags.length - MAX_TAG_REASONS) + ' more tags'])
      : tags;
    const vulns = num(exp.vulnCount) || 0;
    if (vulns > 0) { raise('red'); reasons.push(plural(vulns, 'CVE')); }
    const ports = arr(exp.ports).length;
    if (ports >= 5) raise('amber');
    if (ports > 0) reasons.push(plural(ports, 'port'));
    return { level: level, reasons: reasons };
  }

  // ---------------------------------------------------------------- queue (R8): global FIFO, one in flight, gap, timeout
  const queue = [];
  const stats = { requests: 0, inFlight: 0, maxInFlight: 0 };
  let busy = false;
  let current = null; // { controller } of the request in flight

  function timers() {
    return { set: root.setTimeout, clear: root.clearTimeout };
  }
  function schedule(fn, ms) { timers().set.call(root, fn, ms); }

  function pump() {
    if (busy || queue.length === 0) return;
    busy = true;
    schedule(step, 0); // deferred, so callers can enqueue and prioritise first
  }

  function step() {
    const job = queue.shift();
    if (!job) { busy = false; onIdle(); return; }
    stats.requests++;
    stats.inFlight++;
    if (stats.inFlight > stats.maxInFlight) stats.maxInFlight = stats.inFlight;
    execute(job.url).then(function (result) {
      stats.inFlight--;
      current = null;
      try { job.done(result); } catch (e) { /* a failing consumer must not stop the queue */ }
      if (queue.length) schedule(step, config.gapMs);
      else schedule(function () { if (queue.length) step(); else { busy = false; onIdle(); } }, config.gapMs);
    });
  }

  // Never rejects. Resolves { ok:true, status, json } or { ok:false, reason }.
  function execute(url) {
    const fetchFn = root.fetch;
    if (typeof fetchFn !== 'function') return Promise.resolve({ ok: false, reason: 'no-fetch' });
    const controller = typeof root.AbortController === 'function' ? new root.AbortController() : null;
    current = { controller: controller };
    const t = timers();
    let timer = null;
    const timeout = new Promise(function (resolve) {
      timer = t.set.call(root, function () {
        if (controller) { try { controller.abort(); } catch (e) { /* ignore */ } }
        resolve({ ok: false, reason: 'timeout' });
      }, config.timeoutMs);
    });
    const request = Promise.resolve().then(function () {
      return fetchFn.call(root, url, {
        method: 'GET', mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'default',
        redirect: 'follow', signal: controller ? controller.signal : undefined,
      });
    }).then(function (res) {
      return res.text().then(function (text) {
        // Every real response is well under 100 KB; a huge body is treated as a failure, not parsed (Phase 07).
        if (text.length > config.maxResponseChars) return { ok: false, reason: 'too-large' };
        let json = null;
        try { json = text ? JSON.parse(text) : null; } catch (e) { json = null; }
        return { ok: true, status: res.status, json: json };
      });
    }).catch(function () { return { ok: false, reason: 'network' }; }); // CORS blocks surface as TypeError
    return Promise.race([request, timeout]).then(function (r) { t.clear.call(root, timer); return r; });
  }

  // Move every pending job of these keys to the front, keeping their relative order.
  function prioritize(value) {
    const rec = records.get(value);
    const keys = [value];
    if (rec && rec.child) keys.push(rec.child.entry.value);
    const front = [];
    const back = [];
    queue.forEach(function (j) { (keys.indexOf(j.key) !== -1 ? front : back).push(j); });
    queue.length = 0;
    Array.prototype.push.apply(queue, front.concat(back));
  }

  // Insert jobs right after the last pending job of `afterKey` (or at the end).
  function insertJobs(jobs, afterKey) {
    let at = -1;
    for (let i = 0; i < queue.length; i++) if (queue[i].key === afterKey) at = i;
    if (at === -1) Array.prototype.push.apply(queue, jobs);
    else Array.prototype.splice.apply(queue, [at + 1, 0].concat(jobs));
    pump();
  }

  // ---------------------------------------------------------------- cache (R8): Map<value, record>, memory only
  const records = new Map();

  function mergeSection(sections, name, fields, sourceId) {
    if (!obj(fields)) return;
    const sec = sections[name] || (sections[name] = { from: {}, alt: {} });
    Object.keys(fields).forEach(function (k) {
      const v = fields[k];
      if (v === null || v === undefined || k === 'from' || k === 'alt') return;
      if (!(k in sec)) {
        sec[k] = v;
        sec.from[k] = sourceId;
        if (name === 'location' && k === 'cc') { sec.flag = flag(v); sec.from.flag = sourceId; }
      } else if (!same(sec[k], v)) {
        (sec.alt[k] || (sec.alt[k] = [])).push({ value: v, source: sourceId }); // keep both, never merge (R11)
      }
    });
  }
  function same(a, b) {
    const norm = function (x) { return typeof x === 'string' ? x.toLowerCase() : JSON.stringify(x); };
    return norm(a) === norm(b);
  }

  function notify(rec) {
    rec.listeners.forEach(function (fn) { safeCall(fn, rec.entry); });
    if (rec.entry.status === 'done') rec.listeners.clear();
    rec.parents.forEach(function (p) {
      p.entry.sections.resolved.status = rec.entry.status;
      finishIfDone(p);
      notify(p);
    });
  }
  function safeCall(fn, entry) {
    if (typeof fn !== 'function') return;
    try { fn(entry); } catch (e) { /* the UI's problem, never the queue's */ }
  }
  function finishIfDone(rec) {
    if (rec.pending > 0) return;
    if (rec.child && rec.child.entry.status !== 'done') return;
    rec.entry.status = 'done';
  }

  function classify(value) {
    const c = NXI.extract && NXI.extract.classifyIp;
    return typeof c === 'function' ? c(value) : undefined;
  }

  // A CIDR value as NXI.extract classifies it ({ value, type: 'cidr', reserved? }), or null.
  function cidrInfo(value) {
    const X = NXI.extract;
    const c = X && typeof X.classify === 'function' ? X.classify(value) : null;
    return c && c.type === 'cidr' ? c : null;
  }

  function applyResult(rec, src, result) {
    let out = UNAVAILABLE;
    if (result && result.ok) {
      try { out = src.parse(result.json, result.status) || UNAVAILABLE; } catch (e) { out = UNAVAILABLE; }
    }
    rec.entry.sources[src.id] = out.state;
    // An InternetDB 429 still renders as "unavailable" (R9) but is kept apart so auto-research can pause (ADR-0024).
    if (src.id === 'internetdb' && result && result.ok && result.status === 429) {
      rec.entry.rateLimited = (rec.entry.rateLimited || []).concat(['internetdb']);
      pausePrefetch('rate-limit');
    }
    if (out.fields) Object.keys(out.fields).forEach(function (name) { mergeSection(rec.entry.sections, name, out.fields[name], src.id); });
    if (out.resolve && rec.entry.type === 'domain') resolveChild(rec, out.resolve);
    rec.pending--;
    finishIfDone(rec);
    notify(rec);
  }

  // R10: the first public A record goes through the IP pipeline; shown under sections.resolved.
  function resolveChild(rec, ip) {
    const label = classify(ip);
    if (label === undefined || label) {
      rec.entry.sections.resolved = { ip: ip, status: 'done', skipped: label ? 'reserved' : 'unclassified', reserved: label || undefined, sections: {}, sources: {} };
      return;
    }
    let child = records.get(ip);
    if (!child) child = createRecord({ value: ip, type: 'ipv4' }, rec.entry.value);
    rec.child = child;
    child.parents.add(rec);
    rec.entry.sections.resolved = { ip: ip, status: child.entry.status, sections: child.entry.sections, sources: child.entry.sources };
  }

  function createRecord(ioc, afterKey) {
    const list = sourcesFor(ioc.type);
    const entry = { value: ioc.value, type: ioc.type, status: 'loading', sections: {}, sources: {} };
    const rec = { entry: entry, pending: list.length, listeners: new Set(), parents: new Set(), child: null };
    records.set(ioc.value, rec);
    const jobs = list.map(function (src) {
      entry.sources[src.id] = 'pending';
      return { key: ioc.value, url: src.url(ioc.value, ioc.type), done: function (r) { applyResult(rec, src, r); } };
    });
    insertJobs(jobs, afterKey);
    return rec;
  }

  const VALID = {
    ipv4: /^\d{1,3}(?:\.\d{1,3}){3}$/,
    ipv6: /^[0-9a-f:.]{2,45}$/i,
    cidr: /^[0-9a-f:.]{2,45}\/(?:0|[1-9][0-9]{0,2})$/i, // plus NXI.extract.classify below (lengths, address)
    domain: /^(?=.{1,253}$)[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i,
    md5: /^[0-9a-f]{32}$/i,
    sha1: /^[0-9a-f]{40}$/i,
    sha256: /^[0-9a-f]{64}$/i,
  };

  function skipped(ioc, reason) {
    return { value: ioc && typeof ioc.value === 'string' ? ioc.value : '', type: ioc ? ioc.type : undefined, status: 'done', skipped: reason, sections: {}, sources: {} };
  }

  // Start (or replay) the lookups for one clicked IOC. Never throws; returns the live entry.
  // opts.live === false (A5) makes no request. onUpdate(entry) runs synchronously once, then after every source.
  // Why an IOC makes no request ('invalid' | 'reserved'), or null when it may be looked up. Live lookups is separate.
  function precheck(ioc) {
    const value = ioc && typeof ioc.value === 'string' ? ioc.value : '';
    const re = ioc && VALID[ioc.type];
    if (!re || !re.test(value)) return 'invalid';
    const net = ioc.type === 'cidr' ? cidrInfo(value) : null;
    if (ioc.type === 'cidr' && !net) return 'invalid';
    if ((ioc.type === 'ipv4' || ioc.type === 'ipv6') && (ioc.reserved || classify(value))) return 'reserved';
    if (net && (ioc.reserved || net.reserved)) return 'reserved'; // R6 for ranges
    return null;
  }

  function run(ioc, onUpdate, opts) {
    try {
      const o = opts || {};
      const value = ioc && typeof ioc.value === 'string' ? ioc.value : '';
      const why = precheck(ioc);
      if (why === 'invalid') return deliver(skipped(ioc, 'invalid'), onUpdate);
      if (o.live === false) return deliver(skipped(ioc, 'live-off'), onUpdate);
      if (why) return deliver(skipped(ioc, why), onUpdate);
      let rec = records.get(value);
      if (!rec) rec = createRecord({ value: value, type: ioc.type });
      if (rec.entry.status !== 'done' && typeof onUpdate === 'function') rec.listeners.add(onUpdate);
      safeCall(onUpdate, rec.entry);
      if (rec.entry.status !== 'done') prioritize(value);
      return rec.entry;
    } catch (e) {
      return deliver(skipped(ioc, 'error'), onUpdate);
    }
  }
  function deliver(entry, onUpdate) { safeCall(onUpdate, entry); return entry; }

  function unsubscribe(value, fn) {
    const rec = records.get(value);
    if (rec) rec.listeners.delete(fn);
  }

  // Live lookups switched OFF (A5): drop pending requests, abort the one in flight, forget unfinished entries.
  function abortPending() {
    cancelPrefetch();
    queue.length = 0;
    if (current && current.controller) { try { current.controller.abort(); } catch (e) { /* ignore */ } }
    records.forEach(function (rec, key) {
      if (rec.entry.status === 'done') return;
      records.delete(key);
      rec.pending = 0;
      rec.entry.status = 'done';
      rec.entry.cancelled = true;
      rec.listeners.forEach(function (fn) { safeCall(fn, rec.entry); });
      rec.listeners.clear();
    });
  }

  // ---------------------------------------------------------------- auto-research scheduler (§4.13, ADR-0024)
  // One background IOC at a time. The next one starts only when all three gates are open: the settle time after the last
  // list change has passed, delayMs has passed since the previous background IOC's record was done (a domain is done
  // when its resolved IP is), and the global queue is idle (so a clicked card's jobs never wait behind background ones).
  // Cached, reserved and invalid values are skipped without spending a delay slot. A click goes through run() as usual;
  // its value then has a record, so the scheduler skips it. An InternetDB 429 pauses it for the rest of the session.
  const bg = {
    list: [],          // eligible { value, type, reserved } in research order (this list's total)
    next: 0,           // index of the next candidate in list
    delayMs: DEFAULT_DELAY_MS,
    current: null,     // value being researched in the background
    settleTimer: null, delayTimer: null,
    settled: false, delayed: true, waitIdle: false,
    paused: false, reason: null,
    listeners: new Set(),
  };

  function clampDelay(v) {
    if (typeof v !== 'number' || !isFinite(v)) return DEFAULT_DELAY_MS;
    return v < MIN_DELAY_MS ? MIN_DELAY_MS : v;
  }
  function clearTimer(name) {
    if (bg[name] !== null) { timers().clear.call(root, bg[name]); bg[name] = null; }
  }
  function bgNotify() {
    const s = prefetchStatus();
    bg.listeners.forEach(function (fn) { try { fn(s); } catch (e) { /* the UI's problem */ } });
  }

  // Replace the background list with the listed IOCs (any order the caller gives; app.js passes list order).
  function prefetch(iocs, opts) {
    bg.delayMs = clampDelay(opts && opts.delayMs);
    const seen = new Set();
    bg.list = [];
    (Array.isArray(iocs) ? iocs : []).forEach(function (ioc) {
      if (!ioc || PREFETCH_TYPES.indexOf(ioc.type) === -1 || precheck(ioc) || seen.has(ioc.value)) return;
      seen.add(ioc.value);
      bg.list.push({ value: ioc.value, type: ioc.type, reserved: ioc.reserved });
    });
    bg.next = 0;
    if (bg.paused) { bgNotify(); return prefetchStatus(); }
    clearTimer('settleTimer');
    bg.settled = false;
    if (remaining()) bg.settleTimer = timers().set.call(root, function () { bg.settleTimer = null; bg.settled = true; tick(); }, config.settleMs);
    bgNotify();
    return prefetchStatus();
  }

  function remaining() {
    for (let i = bg.next; i < bg.list.length; i++) if (!records.has(bg.list[i].value)) return true;
    return false;
  }

  function tick() {
    if (bg.paused || bg.current !== null || !bg.settled || !bg.delayed) return;
    if (busy || queue.length) { bg.waitIdle = true; return; }
    bg.waitIdle = false;
    while (bg.next < bg.list.length && records.has(bg.list[bg.next].value)) bg.next++; // cached or clicked: no slot spent
    if (bg.next >= bg.list.length) { bgNotify(); return; }
    const ioc = bg.list[bg.next++];
    bg.current = ioc.value;
    run(ioc, function (entry) { backgroundUpdate(ioc.value, entry); }, { live: true });
    bgNotify();
  }

  function backgroundUpdate(value, entry) {
    if (bg.current !== value || !entry || entry.status !== 'done') return;
    bg.current = null;
    if (entry.cancelled || bg.paused) { bgNotify(); return; }
    bg.delayed = false;
    clearTimer('delayTimer');
    bg.delayTimer = timers().set.call(root, function () { bg.delayTimer = null; bg.delayed = true; tick(); }, bg.delayMs);
    bgNotify();
  }

  function onIdle() {
    if (bg.waitIdle) { bg.waitIdle = false; schedule(tick, 0); }
  }

  // Stop: nothing new starts. A background IOC already in flight finishes and fills the cache.
  function cancelPrefetch() {
    clearTimer('settleTimer');
    bg.list = [];
    bg.next = 0;
    bg.current = null;
    bg.settled = false;
    bg.waitIdle = false;
    bgNotify();
  }

  function pausePrefetch(reason) {
    if (bg.paused) return;
    bg.paused = true;
    bg.reason = reason;
    clearTimer('settleTimer');
    clearTimer('delayTimer');
    bg.delayed = true;
    bg.next = bg.list.length;
    bg.current = null;
    bg.waitIdle = false;
    bgNotify();
  }

  // { active, done, total, paused, reason }: done counts listed values whose lookups have finished (clicked ones too).
  function prefetchStatus() {
    let done = 0;
    bg.list.forEach(function (ioc) { const r = records.get(ioc.value); if (r && r.entry.status === 'done') done++; });
    const active = !bg.paused && (bg.current !== null || remaining());
    return { active: active, done: done, total: bg.list.length, paused: bg.paused, reason: bg.reason };
  }

  function onPrefetch(fn) {
    if (typeof fn === 'function') bg.listeners.add(fn);
    return function () { bg.listeners.delete(fn); };
  }

  // 'loading' | 'ready' | 'unavailable' for one card section of an entry (R9).
  function sectionState(entry, name) {
    const e = obj(entry);
    if (!e) return 'unavailable';
    const sec = obj(e.sections) && e.sections[name];
    if (sec) return 'ready';
    const ids = (SECTION_SOURCES[name] || []).filter(function (id) { return id in (e.sources || {}); });
    for (let i = 0; i < ids.length; i++) if (e.sources[ids[i]] === 'pending') return 'loading';
    return 'unavailable';
  }

  NXI.lookup = {
    run: run,
    prioritize: prioritize,
    unsubscribe: unsubscribe,
    abortPending: abortPending,
    prefetch: prefetch,
    cancelPrefetch: cancelPrefetch,
    prefetchStatus: prefetchStatus,
    onPrefetch: onPrefetch,
    clampDelay: clampDelay,
    DEFAULT_DELAY_MS: DEFAULT_DELAY_MS,
    MIN_DELAY_MS: MIN_DELAY_MS,
    PREFETCH_TYPES: PREFETCH_TYPES,
    sectionState: sectionState,
    indicators: indicators,
    flag: flag,
    normalize: normalize,
    sources: SOURCES,
    sourcesFor: sourcesFor,
    SECTION_SOURCES: SECTION_SOURCES,
    RED_TAGS: RED_TAGS,
    IGNORED_TAGS: IGNORED_TAGS,
    // Test and QA hooks (Phase 05/07); they never log.
    configure: function (c) {
      if (c && num(c.gapMs) !== null) config.gapMs = c.gapMs;
      if (c && num(c.timeoutMs) !== null) config.timeoutMs = c.timeoutMs;
      if (c && num(c.maxResponseChars) !== null) config.maxResponseChars = c.maxResponseChars;
      if (c && num(c.settleMs) !== null) config.settleMs = c.settleMs;
    },
    _stats: function () {
      return { queued: queue.length, inFlight: stats.inFlight, requests: stats.requests, maxInFlight: stats.maxInFlight, cached: records.size };
    },
    _reset: function () {
      queue.length = 0;
      records.clear();
      stats.requests = 0; stats.inFlight = 0; stats.maxInFlight = 0;
      busy = false;
      current = null;
      clearTimer('settleTimer');
      clearTimer('delayTimer');
      bg.list = []; bg.next = 0; bg.current = null; bg.settled = false; bg.delayed = true; bg.waitIdle = false;
      bg.paused = false; bg.reason = null; bg.listeners.clear();
    },
  };
})(globalThis);
