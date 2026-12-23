// NXI card.js: popover card: pure view model + positioning helpers, and the DOM controller (render, dismissal, a11y).
// No DOM access at load time (node:vm tests load it); DOM built with createElement/textContent only (S1). -> NXI.card
(function (root) {
  'use strict';
  const NXI = (root.NXI = root.NXI || {});

  const OFFSET = 12; // px from the pointer (R15)
  const MARGIN = 8;  // px kept free at every viewport edge (R15)
  const CPE_VISIBLE = 5;
  // Hostile or huge API values stay readable (Phase 07 threat model, ADR-0021): one value is clipped to MAX_TEXT
  // characters; a list shows ITEMS_VISIBLE values, then up to ITEMS_MAX in total behind "N more", then a count.
  const MAX_TEXT = 200;
  const ITEMS_VISIBLE = 50;
  const ITEMS_MAX = 500;
  const VISIBLE_CHARS = 600; // and inline values stop once their joined text passes this (at least one is shown)
  const SCROLL_GRACE_MS = 150; // scrolls caused by the opening click's own focus do not dismiss
  const UNAVAILABLE_TEXT = 'unavailable from keyless source';
  const TYPE_LABELS = { ipv4: 'IPv4', ipv6: 'IPv6', cidr: 'CIDR', domain: 'Domain', md5: 'MD5', sha1: 'SHA-1', sha256: 'SHA-256' };
  const SOURCE_LABELS = {
    'rdap-ip': 'RDAP', 'ripe-prefix': 'RIPEstat', 'ripe-rir': 'RIPEstat', internetdb: 'Shodan InternetDB', ipinfo: 'ipinfo',
    'dns-a': 'Google DNS', 'dns-mx': 'Google DNS', 'dns-ns': 'Google DNS', 'rdap-domain': 'RDAP', hashlookup: 'CIRCL hashlookup',
  };
  const CIRCL_URL = 'https://www.circl.lu/services/hashlookup/';
  // pointerdown here does not dismiss the card (ADR-0017; row checkboxes and the preamble pane added by ADR-0019;
  // the added rows' ✕ by ADR-0020)
  const KEEP_OPEN = '.actions, .toggles, .ioc-select, .preamble-pane, .added-remove';
  // What a card's Add button may put in the list, per row field (ADR-0020; CIDR rows: ADR-0022 #4).
  const ADDABLE = { Hostnames: { ipv4: true, ipv6: true, domain: true }, 'A records': { ipv4: true, ipv6: true, domain: true }, CIDR: { cidr: true } };
  const NO_REPUTATION_TEXT = 'No reputation page for ranges; open an address from the range instead';

  // ================================================================ pure helpers (tested in node:vm)
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function list(v) { return Array.isArray(v) ? v : []; }
  function finite(n, fallback) { return typeof n === 'number' && isFinite(n) ? n : fallback; }

  // One axis of positionCard. flip: undefined = choose a side, true = before the pointer, false = after it.
  function placeAxis(p, size, view, flip) {
    if (flip === undefined) {
      const roomAfter = view - MARGIN - (p + OFFSET);
      const roomBefore = p - OFFSET - MARGIN;
      flip = size > roomAfter && (size <= roomBefore || roomBefore > roomAfter);
    }
    let pos = flip ? p - OFFSET - size : p + OFFSET;
    pos = Math.min(pos, view - MARGIN - size); // clamp: never past the far edge...
    pos = Math.max(pos, MARGIN);               // ...and never past the near one (wins on tiny viewports)
    return { pos: Math.round(pos), flip: flip };
  }

  // R15: about 12 px right of and below the pointer, flipped left/up when it does not fit, clamped with an 8 px margin.
  // side ({ left, up }) keeps an earlier choice, so a card that grows is clamped instead of jumping to the other side.
  function positionCard(pointer, size, viewport, side) {
    const p = isObj(pointer) ? pointer : {};
    const s = isObj(size) ? size : {};
    const v = isObj(viewport) ? viewport : {};
    const keep = isObj(side) ? side : {};
    const x = placeAxis(finite(p.x, 0), Math.max(0, finite(s.w, 0)), Math.max(0, finite(v.w, 0)), keep.left);
    const y = placeAxis(finite(p.y, 0), Math.max(0, finite(s.h, 0)), Math.max(0, finite(v.h, 0)), keep.up);
    return { x: x.pos, y: y.pos, left: x.flip, up: y.flip };
  }

  // "27 years old" / "3 months old" / "12 days old" from whole days (the engine's ageDays).
  function formatAge(days) {
    if (typeof days !== 'number' || !isFinite(days) || days < 0) return null;
    const plural = function (n, w) { return n + ' ' + w + (n === 1 ? '' : 's') + ' old'; };
    if (days >= 365) return plural(Math.floor(days / 365.25) || 1, 'year');
    if (days >= 31) return plural(Math.floor(days / 30.44), 'month');
    return plural(days, 'day');
  }

  // RDAP timestamps -> YYYY-MM-DD (UTC); anything unparseable is shown as returned.
  function formatDate(value) {
    if (typeof value !== 'string') return null;
    const t = Date.parse(value);
    return isFinite(t) ? new Date(t).toISOString().slice(0, 10) : value;
  }

  function countryName(cc) {
    try {
      if (typeof Intl === 'object' && typeof Intl.DisplayNames === 'function') {
        const name = new Intl.DisplayNames(['en'], { type: 'region' }).of(cc);
        if (name && name !== cc) return name;
      }
    } catch (e) { /* unknown code: show the code only */ }
    return null;
  }

  function formatValue(key, v) {
    if (v === null || v === undefined) return '';
    if (key === 'asn') return 'AS' + v;
    if (key === 'cc') { const n = countryName(v); return n ? n + ' (' + v + ')' : String(v); }
    if (key === 'size') return v + (v === 1 ? ' byte' : ' bytes');
    if (key === 'created' || key === 'expires') return formatDate(v) || String(v);
    if (Array.isArray(v)) return v.join(', ');
    return String(v);
  }

  // Clip one displayed value; the ellipsis says it was cut (the source's full text is never rewritten otherwise).
  function clip(v) {
    const t = String(v);
    return t.length > MAX_TEXT ? t.slice(0, MAX_TEXT - 1) + '…' : t;
  }

  function sourceLabel(id) { return SOURCE_LABELS[id] || id; }

  // "(RIPEstat: 15169)"-style notes for values another source disagreed on (ADR-0015 #3).
  function altNotes(sec, key) {
    const alts = isObj(sec.alt) ? list(sec.alt[key]) : [];
    return alts.map(function (a) { return sourceLabel(a.source) + ': ' + clip(formatValue(key, a.value)); });
  }

  function sourcesOf(sec) {
    const out = [];
    if (!isObj(sec) || !isObj(sec.from)) return out;
    Object.keys(sec.from).forEach(function (k) { const l = sourceLabel(sec.from[k]); if (out.indexOf(l) === -1) out.push(l); });
    return out;
  }

  function anyPending(entry, name) {
    const ids = (NXI.lookup && NXI.lookup.SECTION_SOURCES && NXI.lookup.SECTION_SOURCES[name]) || [];
    const src = isObj(entry.sources) ? entry.sources : {};
    return ids.some(function (id) { return src[id] === 'pending'; });
  }

  function stateOf(entry, name) {
    return NXI.lookup && typeof NXI.lookup.sectionState === 'function' ? NXI.lookup.sectionState(entry, name) : 'unavailable';
  }

  function row(label, sec, key, extra) {
    if (!(key in sec) || sec[key] === null || sec[key] === undefined) return null;
    const value = clip(formatValue(key, sec[key])) + (extra || '');
    if (value === '') return null;
    return { label: label, value: value, alt: altNotes(sec, key) };
  }
  // visible: how many values show inline (default ITEMS_VISIBLE); the rest, up to ITEMS_MAX, go behind "N more";
  // anything beyond that is counted in `omitted`, never rendered.
  function itemsRow(label, values, visible) {
    const all = list(values);
    const n = typeof visible === 'number' ? visible : ITEMS_VISIBLE;
    const shown = all.slice(0, ITEMS_MAX).map(clip);
    let k = 0;
    let chars = 0;
    while (k < shown.length && k < n && (k === 0 || chars + shown[k].length + 2 <= VISIBLE_CHARS)) { chars += shown[k].length + 2; k++; }
    const r = { label: label, items: shown.slice(0, k), more: shown.slice(k), alt: [] };
    if (all.length > ITEMS_MAX) r.omitted = all.length - ITEMS_MAX;
    return r;
  }
  // The Add button's data for a Hostnames, A records or CIDR row (ADR-0020 #1, #2; ADR-0022 #4): the row's values that
  // classify (NXI.extract.classify, the same rule as the list's store) as a type that field may add, normalised and
  // deduped; null when none is valid. items: strings, or { value, source } where `source` names the data source the
  // value came from; those labels go into the spec's `sources` map (normalised value -> label).
  function addSpec(field, from, items) {
    const X = NXI.extract;
    const allowed = ADDABLE[field] || {};
    if (!X || typeof X.classify !== 'function' || typeof from !== 'string' || !from) return null;
    const seen = new Set();
    const candidates = [];
    const sources = {};
    items.forEach(function (item) {
      const raw = isObj(item) ? item.value : item;
      const ioc = typeof raw === 'string' || typeof raw === 'number' ? X.classify(String(raw)) : null;
      if (!ioc || !allowed[ioc.type]) return;
      const k = X.key(ioc);
      if (seen.has(k)) return;
      seen.add(k);
      candidates.push(ioc.value);
      if (isObj(item) && typeof item.source === 'string' && item.source) sources[ioc.value] = item.source;
    });
    if (!candidates.length) return null;
    const spec = { field: field, from: from, candidates: candidates };
    if (Object.keys(sources).length) spec.sources = sources;
    return spec;
  }
  // values: the row's full list (not the clipped display), so a value past the visible ones can still be added.
  function withAdd(r, field, from, values) {
    const add = addSpec(field, from, list(values));
    if (add) r.add = add;
    return r;
  }
  function compactRows(rows) { return rows.filter(Boolean); }
  function sectionOf(entry, name) {
    const secs = isObj(entry.sections) ? entry.sections : {};
    return isObj(secs[name]) ? secs[name] : {};
  }

  // ---------------------------------------------------------------- section builders: entry -> plain objects
  function locationSection(entry) {
    const sec = sectionOf(entry, 'location');
    const country = sec.cc ? row('Country', sec, 'cc') : null;
    if (country && sec.flag) country.value = sec.flag + ' ' + country.value;
    return { rows: compactRows([row('City', sec, 'city'), row('Region', sec, 'region'), country]), sources: sourcesOf(sec) };
  }

  // Every CIDR a Network section's CIDR row shows (ADR-0022 #4): the primary value (RDAP joins several with ", ") and
  // each other source's alternative, as { value, source } for addSpec. Raw source values: addSpec validates them.
  function cidrCandidates(sec) {
    const out = [];
    const push = function (v, sourceId) {
      if (typeof v !== 'string') return;
      v.split(',').forEach(function (part) { out.push({ value: part.trim(), source: sourceLabel(sourceId) }); });
    };
    push(sec.cidr, isObj(sec.from) ? sec.from.cidr : null);
    (isObj(sec.alt) ? list(sec.alt.cidr) : []).forEach(function (a) { if (isObj(a)) push(a.value, a.source); });
    return out;
  }

  // from: the card's own IOC value (the provenance an added CIDR carries).
  function networkSection(entry, from) {
    const sec = sectionOf(entry, 'network');
    const cidr = row('CIDR', sec, 'cidr');
    if (cidr) withAdd(cidr, 'CIDR', from, cidrCandidates(sec));
    return {
      rows: compactRows([
        row('ASN', sec, 'asn'), row('Holder', sec, 'holder'), row('Organisation', sec, 'org'), row('Net name', sec, 'name'),
        row('Handle', sec, 'handle'), cidr, row('Range', sec, 'range'), row('RIR', sec, 'rir'),
        row('Allocation', sec, 'allocation'),
      ]),
      sources: sourcesOf(sec),
    };
  }

  // from: the card's own IOC value (the provenance an added IOC carries).
  function exposureSection(entry, from) {
    const sec = sectionOf(entry, 'exposure');
    if (sec.noData) return { rows: [], note: 'No exposure data: InternetDB has no record of this address.', sources: ['Shodan InternetDB'] };
    const cpes = list(sec.cpes);
    const rows = [
      itemsRow('Open ports', list(sec.ports).length ? list(sec.ports) : ['none seen']),
      { label: 'Known CVEs', value: String(finite(sec.vulnCount, 0)), alt: [] },
    ];
    if (list(sec.hostnames).length) rows.push(withAdd(itemsRow('Hostnames', list(sec.hostnames)), 'Hostnames', from, sec.hostnames));
    if (list(sec.tags).length) rows.push(itemsRow('Tags', list(sec.tags)));
    if (cpes.length) rows.push(itemsRow('CPEs', cpes, CPE_VISIBLE));
    return { rows: rows, sources: sourcesOf(sec) };
  }

  function sameSet(a, b) {
    if (a.length !== b.length) return false;
    const x = a.slice().sort();
    const y = b.slice().sort();
    return x.every(function (v, i) { return v === y[i]; });
  }

  function domainSection(entry) {
    const sec = sectionOf(entry, 'domain');
    const rows = [];
    const age = formatAge(sec.ageDays);
    rows.push(row('Registrar', sec, 'registrar'), row('Created', sec, 'created', age ? ' (' + age + ')' : ''), row('Expires', sec, 'expires'));
    if (list(sec.status).length) rows.push(itemsRow('Status', list(sec.status)));
    const ns = list(sec.ns);
    const rdapNs = list(sec.nameservers);
    if (ns.length) {
      const r = itemsRow('Nameservers', ns);
      if (rdapNs.length && !sameSet(ns, rdapNs)) r.alt = ['RDAP: ' + clip(rdapNs.join(', '))];
      rows.push(r);
    } else if (rdapNs.length) rows.push(itemsRow('Nameservers', rdapNs));
    if (sec.nullMx) rows.push({ label: 'MX', value: 'accepts no mail (null MX, RFC 7505)', alt: [] });
    else if (list(sec.mx).length) rows.push(itemsRow('MX', list(sec.mx)));
    return {
      rows: compactRows(rows),
      note: sec.nxdomain ? 'NXDOMAIN: Google DNS says this name does not exist.' : null,
      sources: sourcesOf(sec),
    };
  }

  function hashSection(entry) {
    const sec = sectionOf(entry, 'hash');
    if (sec.known === false) return { rows: [], note: 'Not in CIRCL hashlookup.', sources: ['CIRCL hashlookup'], link: { href: CIRCL_URL, text: 'About CIRCL hashlookup' } };
    const rows = compactRows([row('File name', sec, 'filename'), row('Source', sec, 'source'), row('Size', sec, 'size'), row('CIRCL trust', sec, 'trust')]);
    rows.unshift({ label: 'Status', value: 'Known file', alt: [] });
    return { rows: rows, sources: ['CIRCL hashlookup'], link: { href: CIRCL_URL, text: 'Data: CIRCL hashlookup (CC BY)' } };
  }

  const BUILDERS = { location: locationSection, network: networkSection, exposure: exposureSection, domain: domainSection, hash: hashSection };
  const TITLES = { location: 'Location', network: 'Network', exposure: 'Exposure', domain: 'Domain', hash: 'Hash' };

  // One card section: { key, title, state, rows, note?, sources, link?, more? (a source still pending) }.
  function section(entry, name, keyPrefix, from) {
    const state = stateOf(entry, name);
    const out = { key: (keyPrefix || '') + name, title: TITLES[name], state: state, rows: [], sources: [] };
    if (state !== 'ready') return out;
    const built = BUILDERS[name](entry, from);
    out.rows = built.rows;
    out.sources = built.sources;
    if (built.note) out.note = built.note;
    if (built.link) out.link = built.link;
    if (!out.rows.length && !out.note) out.note = 'No data returned.';
    if (anyPending(entry, name)) out.more = true;
    return out;
  }

  function resolvedSection(entry, from) {
    const secs = isObj(entry.sections) ? entry.sections : {};
    const dom = sectionOf(entry, 'domain');
    const src = isObj(entry.sources) ? entry.sources : {};
    const out = { key: 'resolved', title: 'Resolves to', state: 'ready', rows: [], sources: [], children: [] };
    if (src['dns-a'] === 'pending') { out.state = 'loading'; return out; }
    const a = list(dom.a);
    if (!a.length) {
      if (src['dns-a'] === 'unavailable' || !('dns-a' in src)) out.state = 'unavailable';
      else out.note = dom.nxdomain ? 'No A records (NXDOMAIN).' : 'No A records.';
      return out;
    }
    out.rows.push(withAdd(itemsRow(a.length === 1 ? 'A record' : 'A records', a), 'A records', from, a));
    out.sources = ['Google DNS'];
    const res = secs.resolved;
    if (!isObj(res)) return out;
    if (res.skipped === 'reserved') {
      out.note = res.ip + ' is a private/reserved address' + (res.reserved ? ' (' + res.reserved + ')' : '') + ': no public data.';
      return out;
    }
    if (res.skipped) return out;
    out.subtitle = 'First public address: ' + res.ip;
    out.children = ['location', 'network', 'exposure'].map(function (n) { return section(res, n, 'resolved-', from); });
    return out;
  }

  function reservedLabel(ioc) {
    if (ioc && typeof ioc.reserved === 'string' && ioc.reserved) return ioc.reserved;
    const X = NXI.extract;
    let label = null;
    if (ioc && ioc.type === 'cidr') {
      const c = X && typeof X.classify === 'function' ? X.classify(String(ioc.value)) : null;
      label = c && c.type === 'cidr' ? c.reserved : null;
    } else if (X && typeof X.classifyIp === 'function' && ioc) label = X.classifyIp(ioc.value);
    return typeof label === 'string' && label ? label : null;
  }

  function indicatorModel(entry) {
    const fn = NXI.lookup && NXI.lookup.indicators;
    const ind = typeof fn === 'function' ? fn(entry.sections) : { level: 'gray', reasons: [] };
    let text = ind.reasons.map(clip).join(' · ');
    if (!text) {
      if (entry.skipped || entry.cancelled) text = 'No signals (no lookup made)';
      else text = entry.status === 'done' ? 'No signals' : 'No signals yet';
    }
    return { level: ind.level, text: text };
  }

  function reputationText(links, type) {
    if (links.vt && links.abuseipdb) return 'Reputation checks live on VirusTotal and AbuseIPDB';
    if (links.vt || (!links.abuseipdb && type !== 'cidr')) return 'Reputation checks live on VirusTotal';
    return links.abuseipdb ? 'Reputation checks live on AbuseIPDB' : NO_REPUTATION_TEXT;
  }

  // The whole card as plain data. ctx: { mode: 'raw'|'defanged' }.
  function buildModel(ioc, entry, ctx) {
    const c = ctx || {};
    const e = isObj(entry) ? entry : { status: 'done', skipped: 'error', sections: {}, sources: {} };
    const type = ioc && ioc.type;
    const value = ioc && typeof ioc.value === 'string' ? ioc.value : '';
    const defang = NXI.extract && NXI.extract.defang;
    const links = {
      vt: NXI.links ? NXI.links.vt(ioc) : null,
      ipinfo: NXI.links ? NXI.links.ipinfo(ioc) : null,
      abuseipdb: NXI.links ? NXI.links.abuseipdb(ioc) : null,
    };
    const model = {
      value: value,
      display: c.mode === 'defanged' && typeof defang === 'function' ? defang(ioc) : value,
      typeLabel: TYPE_LABELS[type] || String(type || ''),
      reserved: type === 'ipv4' || type === 'ipv6' || type === 'cidr' ? reservedLabel(ioc) : null,
      indicators: indicatorModel(e),
      note: null,
      sections: [],
      // VirusTotal has no page for a range (§4.12): the block names the reputation buttons that exist, or says so (never empty).
      reputation: reputationText(links, type),
      links: links,
    };
    if (e.skipped === 'reserved') {
      const what = type === 'cidr' ? 'range' : 'address';
      model.note = { kind: 'reserved', text: 'Private/reserved ' + what + (model.reserved ? ' (' + model.reserved + ')' : '') + ': no public data.' };
    } else if (e.skipped === 'live-off' || e.cancelled) {
      model.note = { kind: 'live-off', text: 'Live lookups are off. Turn them on in the header to query the keyless sources; the launch buttons below still work.' };
    } else if (e.skipped) {
      model.note = { kind: 'none', text: 'No lookup was made for this value.' };
    } else if (type === 'ipv4' || type === 'ipv6') {
      model.sections = ['location', 'network', 'exposure'].map(function (n) { return section(e, n, '', value); });
    } else if (type === 'cidr') {
      model.sections = ['location', 'network'].map(function (n) { return section(e, n, '', value); }); // §4.12: no Exposure
    } else if (type === 'domain') {
      model.sections = [section(e, 'domain'), resolvedSection(e, value)];
    } else if (type === 'md5' || type === 'sha1' || type === 'sha256') {
      model.sections = [section(e, 'hash')];
    }
    return model;
  }

  // ================================================================ DOM controller
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function launch(href, cls, text) {
    const a = el('a', 'launch ' + cls);
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.appendChild(el('span', 'launch-text', text));
    a.appendChild(el('span', 'launch-arrow', '↗'));
    a.setAttribute('aria-label', 'Open in ' + text + ' (new tab)');
    return a;
  }

  function sourceLink(link) {
    const a = el('a', 'source-link', link.text);
    a.href = link.href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  }

  // ---------------------------------------------------------------- Add button (ADR-0020)
  // Its state is derived from the list every time (sections re-render progressively), never kept on an old node.
  function listApi() {
    const l = NXI.iocList;
    return l && typeof l.addIocs === 'function' && typeof l.has === 'function' ? l : null;
  }

  function paintAdd(btn) {
    const a = btn.nxiAdd;
    const l = listApi();
    const missing = a.candidates.filter(function (v) { return !(l && l.has(v)); });
    const n = missing.length;
    const NOUNS = { Hostnames: ['hostname', 'hostnames'], CIDR: ['CIDR block', 'CIDR blocks'] };
    const nouns = NOUNS[a.field] || ['A record', 'A records'];
    const noun = function (k) { return k === 1 ? nouns[0] : nouns[1]; };
    if (!l) {
      btn.textContent = 'Add';
      btn.setAttribute('aria-disabled', 'true');
      btn.setAttribute('aria-label', 'Adding to Extracted IOCs is unavailable');
    } else if (n === 0) {
      btn.textContent = 'Added';
      btn.setAttribute('aria-disabled', 'true'); // stays focusable, so focus is not lost from the dialog
      btn.setAttribute('aria-label', (a.candidates.length === 1 ? 'The ' + noun(1) + ' is' : 'All ' + a.candidates.length + ' ' + noun(2) + ' are') + ' already in Extracted IOCs');
      btn.title = 'Already in Extracted IOCs';
    } else {
      btn.textContent = n === 1 ? 'Add' : 'Add ' + n;
      btn.removeAttribute('aria-disabled');
      btn.setAttribute('aria-label', 'Add ' + n + ' ' + noun(n) + ' to Extracted IOCs');
      btn.title = 'Add to Extracted IOCs: ' + missing.join(', ');
    }
  }

  function onAdd(e) {
    const btn = e.currentTarget;
    const l = listApi();
    if (!l || btn.getAttribute('aria-disabled') === 'true') return;
    const a = btn.nxiAdd;
    const res = l.addIocs(a.candidates, { from: a.from, field: a.field, sources: a.sources });
    const n = res.added.length;
    const dup = res.skipped.duplicate;
    const msg = n
      ? 'Added ' + n + (n === 1 ? ' IOC' : ' IOCs') + ' from ' + a.from + (dup ? ' (' + dup + ' already listed)' : '')
      : 'Nothing added: ' + (dup === 1 ? 'it is' : 'they are') + ' already listed';
    if (typeof l.status === 'function') l.status(msg);
    refreshAdd(); // also runs from syncList after a re-render; here it covers "nothing added"
  }

  function addButton(add) {
    const btn = el('button', 'card-btn card-add');
    btn.type = 'button';
    btn.nxiAdd = add;
    btn.addEventListener('click', onAdd);
    paintAdd(btn);
    return btn;
  }

  function refreshAdd() {
    if (!state.node) return;
    Array.prototype.forEach.call(state.node.querySelectorAll('.card-add'), paintAdd);
  }

  function renderRows(dl, rows) {
    rows.forEach(function (r) {
      const dt = el('dt', null, r.label);
      const dd = el('dd');
      if (r.items) {
        dd.appendChild(el('span', 'mono', r.items.join(', ')));
        if (r.add) dd.appendChild(addButton(r.add));
        if (r.more && r.more.length) {
          const details = el('details', 'more');
          details.appendChild(el('summary', null, r.more.length + ' more'));
          details.appendChild(el('span', 'mono', r.more.join(', ')));
          dd.appendChild(details);
        }
        if (r.omitted) dd.appendChild(el('span', 'alt', '(' + r.omitted + ' more not shown)'));
      } else {
        dd.appendChild(el('span', 'val', r.value));
        if (r.add) dd.appendChild(addButton(r.add)); // a value row with an Add (the CIDR row, ADR-0022 #4)
      }
      (r.alt || []).forEach(function (a) { dd.appendChild(el('span', 'alt', '(' + a + ')')); });
      dl.appendChild(dt);
      dl.appendChild(dd);
    });
  }

  function skeletons(widths) {
    const sk = el('div', 'skeleton-group');
    sk.setAttribute('aria-hidden', 'true');
    widths.forEach(function (w) { sk.appendChild(el('div', 'skeleton w' + w)); });
    return sk;
  }

  function renderSection(sec, level) {
    const node = el('section', 'card-section');
    node.setAttribute('data-section', sec.key);
    node.setAttribute('data-state', sec.state);
    node.appendChild(el(level === 2 ? 'h4' : 'h3', 'card-section-title', sec.title));
    if (sec.state === 'loading') {
      node.setAttribute('aria-busy', 'true');
      node.appendChild(skeletons([70, 90, 55]));
      node.appendChild(el('span', 'offscreen', 'Loading'));
      return node;
    }
    if (sec.state === 'unavailable') {
      node.appendChild(el('p', 'unavailable', UNAVAILABLE_TEXT));
      return node;
    }
    if (sec.subtitle) node.appendChild(el('p', 'card-subtitle mono', sec.subtitle));
    if (sec.note) node.appendChild(el('p', 'card-note', sec.note));
    if (sec.rows.length) {
      const dl = el('dl', 'card-rows');
      renderRows(dl, sec.rows);
      node.appendChild(dl);
    }
    if (sec.more) node.appendChild(skeletons([55]));
    const children = (sec.children || []).map(function (child) { return renderSection(child, 2); });
    if (sec.sources.length || sec.link) {
      const foot = el('p', 'card-sources', sec.sources.length ? 'Source: ' + sec.sources.join(', ') : '');
      if (sec.link) {
        if (sec.sources.length) foot.appendChild(document.createTextNode(' · '));
        foot.appendChild(sourceLink(sec.link));
      }
      node.appendChild(foot);
    }
    children.forEach(function (child) { node.appendChild(child); }); // nested sections after this section's own source line
    return node;
  }

  const state = {
    node: null, ioc: null, row: null, anchor: null, side: null, listener: null, parts: null,
    sections: new Map(), observer: null, openedAt: 0, closedRow: null, closedAt: 0, copyTimer: null, heldAt: -Infinity,
  };
  let titleSeq = 0;

  function now() { return root.performance && typeof root.performance.now === 'function' ? root.performance.now() : Date.now(); }
  function mode() { return NXI.display && NXI.display.mode === 'defanged' ? 'defanged' : 'raw'; }
  function liveOn() { return !(NXI.prefs && NXI.prefs.live && NXI.prefs.live.on === false); }
  function viewport() {
    const d = document.documentElement;
    return { w: d.clientWidth || root.innerWidth || 0, h: d.clientHeight || root.innerHeight || 0 };
  }

  function place() {
    if (!state.node) return;
    // Layout size, not getBoundingClientRect(): the open animation scales the card, which would under-measure it.
    const size = { w: state.node.offsetWidth, h: state.node.offsetHeight };
    const pos = positionCard(state.anchor, size, viewport(), state.side);
    state.side = { left: pos.left, up: pos.up };
    state.node.style.left = pos.x + 'px';
    state.node.style.top = pos.y + 'px';
    state.node.setAttribute('data-side', (pos.up ? 'up' : 'down') + '-' + (pos.left ? 'left' : 'right'));
  }

  function buildShell(model) {
    const card = el('div', 'card');
    const titleId = 'card-title-' + (++titleSeq);
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-labelledby', titleId);
    card.tabIndex = -1;

    const head = el('header', 'card-head');
    const top = el('div', 'card-top');
    const title = el('h2', 'card-value mono', model.display);
    title.id = titleId;
    const closeBtn = el('button', 'card-btn card-close', '✕');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Close card');
    closeBtn.title = 'Close (Esc)';
    closeBtn.addEventListener('click', function () { close('button'); });
    top.appendChild(title);
    top.appendChild(closeBtn);

    const chips = el('div', 'card-chips');
    chips.appendChild(el('span', 'chip', model.typeLabel));
    if (model.reserved) {
      const r = el('span', 'chip chip-reserved', 'private/reserved');
      r.title = model.reserved;
      chips.appendChild(r);
    }
    const copy = el('button', 'card-btn card-copy', 'Copy');
    copy.type = 'button';
    copy.addEventListener('click', onCopy);
    chips.appendChild(copy);

    const ind = el('div', 'indicators');
    ind.appendChild(el('span', 'indicators-label', 'Indicators'));
    const level = el('span', 'indicators-level');
    const reasons = el('span', 'indicators-reasons');
    ind.appendChild(level);
    ind.appendChild(reasons);
    const bar = el('span', 'indicators-bar');
    bar.setAttribute('aria-hidden', 'true');
    ind.appendChild(bar);

    head.appendChild(top);
    head.appendChild(chips);
    head.appendChild(ind);
    card.appendChild(head);

    const note = el('p', 'card-note card-main-note');
    note.hidden = true;
    const body = el('div', 'card-body');
    card.appendChild(note);
    card.appendChild(body);

    const rep = el('section', 'reputation');
    rep.appendChild(el('h3', 'card-section-title', 'Reputation'));
    rep.appendChild(el('p', null, model.reputation));
    card.appendChild(rep);

    // No launch buttons (a CIDR without a verified page, §4.12): no footer at all, so the card does not end in a gap.
    if (model.links.vt || model.links.ipinfo || model.links.abuseipdb) {
      const foot = el('footer', 'card-launch');
      if (model.links.vt) foot.appendChild(launch(model.links.vt, 'launch-vt', 'VirusTotal'));
      if (model.links.ipinfo) foot.appendChild(launch(model.links.ipinfo, 'launch-ipinfo', 'IPinfo'));
      if (model.links.abuseipdb) foot.appendChild(launch(model.links.abuseipdb, 'launch-abuseipdb', 'AbuseIPDB'));
      card.appendChild(foot);
    }

    state.parts = { title: title, copy: copy, ind: ind, level: level, reasons: reasons, note: note, body: body };
    return card;
  }

  // A section (or a nested one) left the loading state: fade it in (R16).
  function sectionFilled(a, b) {
    if (a.state === 'loading' && b.state !== 'loading') return true;
    const ac = a.children || [];
    return (b.children || []).some(function (c, i) { return !ac[i] || (ac[i].state === 'loading' && c.state !== 'loading'); });
  }

  function render(model) {
    const p = state.parts;
    p.title.textContent = model.display;
    p.ind.setAttribute('data-level', model.indicators.level);
    p.level.textContent = model.indicators.level;
    p.reasons.textContent = model.indicators.text;
    p.note.hidden = !model.note;
    p.note.textContent = model.note ? model.note.text : '';
    if (model.note) p.note.setAttribute('data-kind', model.note.kind);
    const seen = new Set();
    model.sections.forEach(function (sec, i) {
      const sig = JSON.stringify(sec);
      const prev = state.sections.get(sec.key);
      let node = prev && prev.node;
      if (!prev || prev.sig !== sig) {
        const fresh = renderSection(sec, 1);
        if (prev && sectionFilled(prev.sec, sec)) fresh.classList.add('filled');
        if (node && node.parentNode === p.body) p.body.replaceChild(fresh, node);
        node = fresh;
        state.sections.set(sec.key, { sig: sig, node: node, sec: sec });
      }
      seen.add(sec.key);
      if (p.body.children[i] !== node) p.body.insertBefore(node, p.body.children[i] || null);
    });
    state.sections.forEach(function (v, k) {
      if (seen.has(k)) return;
      if (v.node.parentNode) v.node.parentNode.removeChild(v.node);
      state.sections.delete(k);
    });
  }

  function update(entry) {
    if (!state.node) return;
    try {
      render(buildModel(state.ioc, entry, { mode: mode() }));
    } catch (e) {
      render(buildModel(state.ioc, { status: 'done', skipped: 'error', sections: {}, sources: {} }, { mode: mode() }));
    }
  }

  function onCopy() {
    const text = state.parts.title.textContent;
    const btn = state.parts.copy;
    const copy = NXI.app && NXI.app.copyText;
    const done = function (ok) {
      btn.textContent = ok ? 'Copied' : 'Copy failed';
      root.clearTimeout(state.copyTimer);
      state.copyTimer = root.setTimeout(function () { btn.textContent = 'Copy'; }, 1500);
    };
    if (typeof copy === 'function') copy(text).then(done, function () { done(false); });
    else done(false);
  }

  function focusables() {
    return Array.prototype.filter.call(
      state.node.querySelectorAll('button, a[href], summary'),
      function (n) { return n.getClientRects().length > 0; }
    );
  }

  // Keep Tab inside the card while it is open (it is a dialog); Esc closes.
  function onKeydown(e) {
    if (!state.node) return;
    if (e.key === 'Escape') { e.preventDefault(); close('escape'); return; }
    if (e.key !== 'Tab' || !state.node.contains(document.activeElement)) return;
    const items = focusables();
    if (!items.length) { e.preventDefault(); return; }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || active === state.node)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
  }

  function onPointerdown(e) {
    if (!state.node || state.node.contains(e.target)) return;
    // The Raw/Defanged buttons and header toggles act on the open card (header value, Live off note), so they keep it open.
    if (e.target && e.target.closest && e.target.closest(KEEP_OPEN)) return;
    const row = e.target && e.target.closest ? e.target.closest('li.ioc') : null;
    const sameRow = row && row === state.row;
    close('outside');
    if (sameRow) { state.closedRow = row; state.closedAt = now(); } // a click on the open card's own row toggles it shut
  }

  function onScroll(e) {
    if (!state.node) return;
    if (e.target && e.target.nodeType === 1 && state.node.contains(e.target)) return; // scrolling inside the card
    if (now() - Math.max(state.openedAt, state.heldAt) < SCROLL_GRACE_MS) return; // opening click, or a list re-render
    close('scroll');
  }

  // The IOC list is about to re-render under an open card (an Add, a ✕, a memo edit): a scroll event that re-render
  // causes (the pane's scrollTop clamped) is not the user scrolling, so it does not dismiss (ADR-0020 addendum).
  function holdScroll() { state.heldAt = now(); }

  // After a list re-render: point the card at the new row node for the same value (Esc focus return and same-row
  // toggle compare nodes, ADR-0017 #2, #3), or at nothing if the row is gone; refresh the Add buttons' state.
  function syncList(findRow) {
    if (!state.node) return;
    if (state.row && typeof findRow === 'function') {
      const value = state.row.nxiIoc ? state.row.nxiIoc.value : state.ioc.value;
      state.row = findRow(value) || null;
    }
    refreshAdd();
  }

  function onResize() { place(); }

  function listen(on) {
    const m = on ? 'addEventListener' : 'removeEventListener';
    document[m]('keydown', onKeydown, true);
    document[m]('pointerdown', onPointerdown, true);
    document[m]('scroll', onScroll, true); // capture: catches the window and both panes (scroll does not bubble)
    root[m]('resize', onResize);
  }

  // anchor: { x, y } in viewport px (the pointer, or a point next to the row for keyboard opens); row: the IOC row.
  function open(ioc, anchor, row) {
    if (!ioc || typeof ioc.value !== 'string') return;
    close('replace');
    const container = document.getElementById('card-root') || document.body;
    const a = isObj(anchor) ? anchor : {};
    state.ioc = ioc;
    state.row = row || null;
    state.anchor = { x: finite(a.x, 0), y: finite(a.y, 0) };
    state.side = null;
    state.sections = new Map();
    state.openedAt = now();
    state.node = buildShell(buildModel(ioc, { status: 'loading', sections: {}, sources: {} }, { mode: mode() }));
    container.hidden = false;
    container.appendChild(state.node);
    state.listener = update;
    NXI.lookup.run(ioc, state.listener, { live: liveOn() }); // calls update synchronously (replay or first pending state)
    place();
    if (typeof root.ResizeObserver === 'function') {
      state.observer = new root.ResizeObserver(function () { place(); });
      state.observer.observe(state.node);
    }
    listen(true);
    try { state.node.focus({ preventScroll: true }); } catch (e) { state.node.focus(); }
    if (NXI.audio && typeof NXI.audio.click === 'function') NXI.audio.click(ioc.type);
  }

  function close(reason) {
    if (!state.node) return;
    const node = state.node;
    const hadFocus = node.contains(document.activeElement);
    listen(false);
    if (state.observer) { state.observer.disconnect(); state.observer = null; }
    if (state.ioc && NXI.lookup) NXI.lookup.unsubscribe(state.ioc.value, state.listener);
    root.clearTimeout(state.copyTimer);
    const container = node.parentNode;
    if (container) {
      container.removeChild(node);
      if (container.id === 'card-root' && !container.children.length) container.hidden = true;
    }
    const row = state.row;
    state.node = null; state.ioc = null; state.row = null; state.listener = null; state.parts = null; state.sections = new Map();
    // Return focus to the row, except when the user clicked elsewhere (that click owns the focus) or another card opens.
    if (reason !== 'outside' && reason !== 'replace' && (hadFocus || reason === 'escape' || reason === 'button') && row && row.isConnected) {
      try { row.focus({ preventScroll: true }); } catch (e) { row.focus(); }
    }
  }

  // True once, right after a pointerdown on the open card's own row closed it (so that click does not reopen it).
  function consumeToggle(row) {
    const hit = state.closedRow === row && now() - state.closedAt < 1000;
    state.closedRow = null;
    return hit;
  }

  function refreshMode() {
    if (!state.node || !state.ioc) return;
    const defang = NXI.extract && NXI.extract.defang;
    state.parts.title.textContent = mode() === 'defanged' && typeof defang === 'function' ? defang(state.ioc) : state.ioc.value;
  }

  NXI.card = {
    open: open,
    close: function () { close('api'); },
    isOpen: function () { return !!state.node; },
    current: function () { return state.ioc; },
    refreshMode: refreshMode,
    consumeToggle: consumeToggle,
    holdScroll: holdScroll,
    syncList: syncList,
    // Pure helpers (tests).
    positionCard: positionCard,
    buildModel: buildModel,
    formatAge: formatAge,
    formatDate: formatDate,
    OFFSET: OFFSET,
    MARGIN: MARGIN,
    UNAVAILABLE_TEXT: UNAVAILABLE_TEXT,
    MAX_TEXT: MAX_TEXT,
    ITEMS_VISIBLE: ITEMS_VISIBLE,
    ITEMS_MAX: ITEMS_MAX,
    VISIBLE_CHARS: VISIBLE_CHARS,
  };
})(globalThis);
