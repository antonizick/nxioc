// NXI app.js: wiring: theme, preferences, memo input, IOC list rendering, Raw/Defanged/Copy all.
// Preferences only in localStorage (S4): nxi.theme, nxi.sound, nxi.live, nxi.auto. DOM built with textContent only (S1).
//
// ===== Custom header link (edit these two lines) ================================================
// A button shown to the left of "Live lookups" that opens CUSTOM_LINK_URL in a new tab.
// It is hidden when CUSTOM_LINK_LABEL has fewer than 2 characters (after trimming), and also when
// CUSTOM_LINK_URL is not an absolute http(s) URL. Example: 'Runbook' and 'https://wiki.example.com/soc'.
const CUSTOM_LINK_LABEL = '';
const CUSTOM_LINK_URL = '';
//
// ===== Block message preamble (edit this line) ==================================================
// The first line of the block message that the pane above "Extracted IOCs" copies. The message is this
// line (trailing spaces dropped) followed by one selected IOC per line, in list order and in the current
// Raw/Defanged mode. Leave it '' for a message of IOC lines only. Example: 'Please add to the firewall blocklist:'.
const PREAMBLE = 'SOC please block: ';
//
// ===== Auto-research (edit these two lines) =====================================================
// With Auto-research on, the app looks up every listed IP, CIDR and domain in the background after a paste, one at a
// time, so a click opens a card that is already filled in. Hashes are never looked up until clicked. "Live lookups" off
// always wins: then nothing leaves the page.
// AUTO_RESEARCH_DEFAULT: true = the "Auto-research" button starts switched on in a browser that has not used the app
// before; false = it starts off (requests only when an IOC is clicked, as in version 1.0.0). Once someone clicks the
// button, their choice is remembered in that browser (localStorage key nxi.auto) and wins over this line. To make an
// edited default take effect again, click the button back, or clear the site's storage in the browser.
const AUTO_RESEARCH_DEFAULT = true;
// AUTO_RESEARCH_DELAY_MS: the pause, in milliseconds, between one IOC's research finishing and the next one starting.
// 5000 = 5 seconds. It keeps the app under the keyless sources' rate limits (Shodan InternetDB answers "too many
// requests" when asked too often). Values below 1000 are raised to 1000; anything that is not a number means 5000.
const AUTO_RESEARCH_DELAY_MS = 5000;
//
// ===== Release version (shown in the page footer) ===============================================
const VERSION = '1.0.0';
// ================================================================================================
(function (root) {
  'use strict';
  const NXI = (root.NXI = root.NXI || {});
  const KEYS = { theme: 'nxi.theme', sound: 'nxi.sound', live: 'nxi.live', auto: 'nxi.auto' };
  const DEBOUNCE_MS = 150;
  // Above this many characters the memo stops soft-wrapping: the browser's own layout of a wrapped multi-MB textarea
  // costs one 500-700 ms task on a 2 MiB paste; unwrapped it is 250-420 ms (Phase 07 measurement, ADR-0021).
  const NOWRAP_CHARS = 256 * 1024;
  const PAGE = 500; // rows rendered per group before "Show N more" (ADR-0011)
  const STATUS_CLEAR_MS = 4000;
  const GROUPS = [['ips', 'IP addresses'], ['cidrs', 'Networks (CIDR)'], ['domains', 'Domains'], ['hashes', 'Hashes']];
  const TYPE_LABELS = { ipv4: 'IPv4', ipv6: 'IPv6', cidr: 'CIDR', domain: 'domain', md5: 'MD5', sha1: 'SHA-1', sha256: 'SHA-256' };
  // A CIDR row gets the neutral "broad" marker below these prefix lengths (§4.12; a size cue, never a verdict).
  const BROAD = { 4: 16, 6: 32 };
  const PREVIEW_CAP = 20; // IOC lines shown in the hover popup; the clipboard always gets the full message
  const EMPTY_RESULT = { ips: [], cidrs: [], domains: [], hashes: [], total: 0, truncated: false };

  function readPref(key) {
    try { return root.localStorage.getItem(key); } catch (e) { return null; }
  }

  function writePref(key, value) {
    try { root.localStorage.setItem(key, value); } catch (e) { /* in-memory only */ }
  }

  function initialTheme() {
    const saved = readPref(KEYS.theme);
    if (saved === 'dark' || saved === 'light') return saved;
    const light = root.matchMedia && root.matchMedia('(prefers-color-scheme: light)').matches;
    return light ? 'light' : 'dark';
  }

  // The theme button is the reference's half-disc icon; its name carries the state.
  function applyTheme(theme, button) {
    document.documentElement.setAttribute('data-theme', theme);
    const label = 'Theme: ' + theme + ' (switch to ' + (theme === 'dark' ? 'light' : 'dark') + ')';
    button.setAttribute('aria-label', label);
    button.title = label;
    button.setAttribute('aria-pressed', String(theme === 'light'));
  }

  // icons: optional [on, off] glyphs for an icon button (the Sounds button shows ♪ / ✕ like Nx-Bookmarks).
  function bindBooleanPref(button, key, defaultValue, icons) {
    const saved = readPref(key);
    const state = { on: saved === null ? defaultValue : saved === 'true' };
    function show() {
      button.setAttribute('aria-pressed', String(state.on));
      if (icons) button.textContent = state.on ? icons[0] : icons[1];
    }
    show();
    button.addEventListener('click', function () {
      state.on = !state.on;
      show();
      writePref(key, String(state.on));
    });
    return state;
  }

  function bindTheme(button) {
    let theme = initialTheme();
    applyTheme(theme, button);
    button.addEventListener('click', function () {
      theme = theme === 'dark' ? 'light' : 'dark';
      applyTheme(theme, button);
      writePref(KEYS.theme, theme);
    });
  }

  // Raw/Defanged two-state toggle (A3). Listeners run on change (the list here; the open card in Phase 05).
  function bindDisplayMode(raw, defanged) {
    const listeners = [];
    const state = {
      mode: 'raw',
      onChange: function (fn) { listeners.push(fn); },
    };
    function set(mode) {
      if (state.mode === mode) return;
      state.mode = mode;
      raw.setAttribute('aria-pressed', String(mode === 'raw'));
      defanged.setAttribute('aria-pressed', String(mode === 'defanged'));
      listeners.forEach(function (fn) { fn(mode); });
    }
    raw.addEventListener('click', function () { set('raw'); });
    defanged.addEventListener('click', function () { set('defanged'); });
    return state;
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function shown(ioc, mode) {
    return mode === 'defanged' && NXI.extract ? NXI.extract.defang(ioc) : ioc.value;
  }

  // "1,048,576" without relying on the runtime's locale data.
  function thousands(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

  // Size of a CIDR value for its row title and "broad" marker (§4.12): { len, family, text, broad }, or null.
  // IPv4 counts addresses ("/13 · 524,288 addresses"); IPv6 gives a power of two ("/32 · 2^96 addresses").
  function cidrSize(value) {
    const m = /^([0-9a-f:.]+)\/(\d{1,3})$/i.exec(typeof value === 'string' ? value : '');
    if (!m) return null;
    const family = m[1].indexOf(':') !== -1 ? 6 : 4;
    const len = Number(m[2]);
    const bits = (family === 4 ? 32 : 128) - len;
    if (bits < 0) return null;
    let count;
    if (bits === 0) count = '1 address';
    else if (family === 4) count = thousands(Math.pow(2, bits)) + ' addresses';
    else count = '2^' + bits + ' addresses';
    return { len: len, family: family, text: '/' + len + ' \u00b7 ' + count, broad: len < BROAD[family] };
  }

  // ================================================================ block message (pure; tested in node:vm)
  // Line 1 of the message: the preamble without trailing whitespace ('' when none is set).
  function preambleLine(preamble) {
    return typeof preamble === 'string' ? preamble.replace(/\s+$/, '') : '';
  }

  // The preamble line, then one IOC per line in the given order and mode; '\n' line endings, no trailing newline.
  function blockMessage(preamble, iocs, mode) {
    const lines = [];
    const head = preambleLine(preamble);
    if (head) lines.push(head);
    (Array.isArray(iocs) ? iocs : []).forEach(function (ioc) {
      if (ioc && typeof ioc.value === 'string') lines.push(shown(ioc, mode));
    });
    return lines.join('\n');
  }

  // The hover popup's text: the message with at most `cap` IOC lines, then "… and N more".
  function blockPreview(preamble, iocs, mode, cap) {
    const all = Array.isArray(iocs) ? iocs : [];
    const max = typeof cap === 'number' && cap >= 0 ? cap : PREVIEW_CAP;
    const text = blockMessage(preamble, all.slice(0, max), mode);
    const rest = all.length - max;
    return rest > 0 ? text + '\n\u2026 and ' + rest + ' more' : text;
  }

  // Selected IOCs, keyed by lower-cased value (extraction dedupes case-insensitively). In memory only (S2, S4).
  // setResult() keeps the selections still present in a new extraction and drops the rest;
  // selected() returns them in list order (IPs, CIDRs, domains, hashes, as rendered), not click order.
  function createSelection() {
    const keys = new Set();
    let result = EMPTY_RESULT;
    const key = function (ioc) { return String(ioc && ioc.value).toLowerCase(); };
    function selected() {
      const out = [];
      GROUPS.forEach(function (g) {
        (result[g[0]] || []).forEach(function (ioc) { if (keys.has(key(ioc))) out.push(ioc); });
      });
      return out;
    }
    return {
      has: function (ioc) { return keys.has(key(ioc)); },
      set: function (ioc, on) {
        if (!ioc || typeof ioc.value !== 'string') return false;
        if (on) keys.add(key(ioc)); else keys.delete(key(ioc));
        return on;
      },
      setResult: function (next) {
        result = next || EMPTY_RESULT;
        const present = new Set();
        GROUPS.forEach(function (g) { (result[g[0]] || []).forEach(function (ioc) { present.add(key(ioc)); }); });
        keys.forEach(function (k) { if (!present.has(k)) keys.delete(k); });
      },
      selected: selected,
      count: function () { return selected().length; },
      message: function (preamble, mode) { return blockMessage(preamble, selected(), mode); },
      preview: function (preamble, mode, cap) { return blockPreview(preamble, selected(), mode, cap); },
    };
  }

  // ================================================================ added IOCs (pure; tested in node:vm; ADR-0020)
  // IOCs added from a card (Hostnames, A records, CIDR). In memory only (S4): kept across memo edits, cleared by an emptied
  // memo or a reload. Each value is validated and normalised with NXI.extract.classify (third-party data is untrusted)
  // and deduped with extraction's own keys (NXI.extract.key) against the last extracted result and earlier adds.
  // merge(extracted) remembers that result, drops any added value the extraction now contains (extracted wins), and
  // returns a new result: each group's extracted rows followed by its added rows, in the order they were added.
  const GROUP_OF = { ipv4: 'ips', ipv6: 'ips', cidr: 'cidrs', domain: 'domains', md5: 'hashes', sha1: 'hashes', sha256: 'hashes' };
  function createAdded() {
    const items = [];      // added IOC objects, insertion order
    const keys = new Set(); // their dedupe keys
    let baseKeys = new Set();
    const X = function () { return NXI.extract; };
    function keysOf(result) {
      const s = new Set();
      GROUPS.forEach(function (g) {
        ((result && result[g[0]]) || []).forEach(function (ioc) { const k = X().key(ioc); if (k) s.add(k); });
      });
      return s;
    }
    function keyOfValue(value) { const ioc = X().classify(value); return ioc ? X().key(ioc) : null; }
    function drop(i) { keys.delete(X().key(items[i])); items.splice(i, 1); }
    return {
      // candidates: strings; origin: { from, field, sources? }. sources (optional) maps a candidate's normalised value
      // to the label of the data source it came from (CIDR rows, where sources can disagree; ADR-0022 #4).
      // -> { added: [ioc…], skipped: { duplicate, invalid } }
      add: function (candidates, origin) {
        const o = origin || {};
        const from = typeof o.from === 'string' ? o.from : '';
        const field = typeof o.field === 'string' ? o.field : '';
        const sources = o.sources && typeof o.sources === 'object' ? o.sources : null;
        const out = { added: [], skipped: { duplicate: 0, invalid: 0 } };
        (Array.isArray(candidates) ? candidates : []).forEach(function (c) {
          const ioc = X().classify(c);
          const k = ioc && GROUP_OF[ioc.type] ? X().key(ioc) : null;
          if (!k) { out.skipped.invalid++; return; }
          if (baseKeys.has(k) || keys.has(k)) { out.skipped.duplicate++; return; }
          ioc.added = { from: from, field: field };
          const src = sources && Object.prototype.hasOwnProperty.call(sources, ioc.value) ? sources[ioc.value] : null;
          if (typeof src === 'string' && src) ioc.added.source = src;
          keys.add(k);
          items.push(ioc);
          out.added.push(ioc);
        });
        return out;
      },
      remove: function (value) {
        const k = keyOfValue(value);
        for (let i = 0; i < items.length; i++) if (X().key(items[i]) === k) { drop(i); return true; }
        return false;
      },
      clear: function () { items.length = 0; keys.clear(); },
      list: function () { return items.slice(); },
      count: function () { return items.length; },
      // Is the value already in the list (extracted or added)? Used for the card's Add button state.
      has: function (value) { const k = keyOfValue(value); return !!k && (baseKeys.has(k) || keys.has(k)); },
      isAdded: function (value) { const k = keyOfValue(value); return !!k && keys.has(k); },
      merge: function (extracted) {
        const base = extracted || EMPTY_RESULT;
        baseKeys = keysOf(base);
        for (let i = items.length - 1; i >= 0; i--) if (baseKeys.has(X().key(items[i]))) drop(i); // extracted wins
        const out = {};
        GROUPS.forEach(function (g) { out[g[0]] = (base[g[0]] || []).slice(); });
        items.forEach(function (ioc) { out[GROUP_OF[ioc.type]].push(ioc); });
        out.total = GROUPS.reduce(function (n, g) { return n + out[g[0]].length; }, 0);
        out.truncated = !!base.truncated;
        out.added = items.length;
        return out;
      },
    };
  }

  // One focusable row per IOC (Phase 05 delegates click/keydown on these). The checkbox comes first and is not a
  // tab stop (Space on the focused row toggles it); the value span is kept as li.nxiValue for refreshMode/rowAnchor.
  // Added rows (ADR-0020) also get the "added" marker (provenance in its text, not colour alone) and a ✕ button.
  function makeRow(ioc, mode, selected) {
    const li = el('li', 'ioc' + (selected ? ' is-selected' : '') + (ioc.added ? ' is-added' : ''));
    li.tabIndex = 0;
    li.setAttribute('data-value', ioc.value);
    li.setAttribute('data-type', ioc.type);
    const box = el('input', 'ioc-select');
    box.type = 'checkbox';
    box.tabIndex = -1;
    box.checked = !!selected;
    box.setAttribute('aria-label', 'Select ' + ioc.value + ' for the block message');
    li.appendChild(box);
    const value = el('span', 'ioc-value', shown(ioc, mode));
    li.appendChild(value);
    li.nxiValue = value;
    li.nxiBox = box;
    li.appendChild(el('span', 'chip', TYPE_LABELS[ioc.type] || ioc.type));
    if (ioc.reserved) {
      li.setAttribute('data-reserved', ioc.reserved);
      const mark = el('span', 'marker', 'private/reserved');
      mark.title = ioc.reserved;
      li.appendChild(mark);
    }
    const size = ioc.type === 'cidr' ? cidrSize(ioc.value) : null;
    if (size) {
      li.title = size.text;
      if (size.broad) {
        li.setAttribute('data-broad', 'true');
        const mark = el('span', 'marker broad-marker', 'broad');
        mark.title = 'Broad range: ' + size.text;
        mark.appendChild(el('span', 'offscreen', ' (' + size.text + ')'));
        li.appendChild(mark);
      }
    }
    if (ioc.added) {
      const from = ioc.added.from;
      const detail = [ioc.added.field, ioc.added.source].filter(Boolean).join(', ');
      const where = 'Added from the ' + from + ' card' + (detail ? ' (' + detail + ')' : '');
      li.setAttribute('data-added-from', from);
      const mark = el('span', 'added-marker', 'added');
      mark.title = where;
      mark.appendChild(el('span', 'offscreen', ' (' + where + ')'));
      li.appendChild(mark);
      const rm = el('button', 'added-remove', '✕');
      rm.type = 'button';
      rm.tabIndex = -1; // like the checkbox: no extra tab stop; Delete on the focused row does the same
      rm.setAttribute('aria-label', 'Remove ' + ioc.value + ' (added from ' + from + ')');
      rm.title = 'Remove (Delete)';
      li.appendChild(rm);
    }
    const launch = launchGroup(ioc);
    if (launch) li.appendChild(launch); // always last: the right-hand column (after ✕ on added rows)
    li.nxiIoc = ioc;
    return li;
  }

  // Research buttons at the far right of a row (§4.15, ADR-0026): the same list and order as the card footer
  // (NXI.links.all), each a real link to a fixed template with the raw validated value, never the defanged text (R2, S5).
  // Not tab stops (like the checkbox and ✕): keyboard users reach the same buttons through the card (Enter); screen
  // readers list them as links with full names. A click only navigates: bindRows returns before copy/open/select.
  function launchGroup(ioc) {
    const list = NXI.links && typeof NXI.links.all === 'function' ? NXI.links.all(ioc) : [];
    if (!list.length) return null;
    const group = el('span', 'row-launch');
    list.forEach(function (l) {
      const a = el('a', 'row-launch-btn row-launch-' + l.id, l.label);
      a.href = l.href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.tabIndex = -1;
      const name = 'Open ' + ioc.value + ' on ' + l.long + ' (new tab)';
      a.setAttribute('aria-label', name);
      a.title = name;
      group.appendChild(a);
    });
    return group;
  }

  // A click inside a row's research buttons: the browser navigates, the row does nothing else (§4.15).
  function isLaunchClick(target) {
    return !!(target && typeof target.closest === 'function' && target.closest('.row-launch'));
  }

  function IocList(container, emptyEl, status, display, selection, added) {
    this.container = container;
    this.emptyEl = emptyEl;
    this.status = status;
    this.display = display;
    this.selection = selection;
    this.added = added || createAdded();
    this.onRender = null;
    this.extracted = EMPTY_RESULT; // the last extraction result, without added IOCs
    this.result = EMPTY_RESULT;    // what is rendered: extracted + added (Copy all and the block message use this)
    this.rows = [];
    this.groupsEl = null;
  }

  // A new extraction: render it merged with the added IOCs.
  IocList.prototype.show = function (extracted) {
    this.extracted = extracted || EMPTY_RESULT;
    this.render(this.added.merge(this.extracted));
  };

  // From a card's Add button: add the values and re-render from the last extraction (no re-extraction, no request).
  IocList.prototype.addIocs = function (candidates, origin) {
    const res = this.added.add(candidates, origin);
    if (res.added.length) this.show(this.extracted);
    return res;
  };

  IocList.prototype.removeAdded = function (value) {
    if (!this.added.remove(value)) return false;
    this.selection.set({ value: value }, false);
    this.show(this.extracted);
    return true;
  };

  IocList.prototype.has = function (value) { return this.added.has(value); };

  IocList.prototype.rowFor = function (value) {
    for (let i = 0; i < this.rows.length; i++) if (this.rows[i].nxiIoc.value === value) return this.rows[i];
    return null;
  };

  IocList.prototype.render = function (result) {
    // A re-render with a card open must not close it (ADR-0020 addendum): keep the pane's scroll position, tell the
    // card to ignore the scroll event a clamp may cause, and repoint its row reference afterwards (syncList below).
    const card = NXI.card;
    if (card && typeof card.holdScroll === 'function') card.holdScroll();
    const scrollTop = this.container.scrollTop;
    this.result = result;
    this.selection.setResult(result); // re-extraction keeps surviving selections, drops vanished ones
    this.rows = [];
    if (this.groupsEl) this.container.removeChild(this.groupsEl);
    this.groupsEl = el('div', 'ioc-groups');
    if (result.truncated) {
      const mb = Math.round(NXI.extract.MAX_INPUT / 1048576);
      this.groupsEl.appendChild(el('p', 'trunc-notice', 'The pasted text is over ' + mb + ' MB; only the first ' + mb + ' MB was scanned.'));
    }
    const self = this;
    GROUPS.forEach(function (g) {
      const items = result[g[0]];
      if (!items.length) return;
      const section = el('section', 'ioc-group');
      const headingId = 'ioc-h-' + g[0];
      const nAdded = items.filter(function (ioc) { return !!ioc.added; }).length;
      const h = el('h3', 'ioc-group-title', g[1] + ' (' + items.length + (nAdded ? ', ' + nAdded + ' added' : '') + ')');
      h.id = headingId;
      const ul = el('ul', 'ioc-list');
      ul.setAttribute('aria-labelledby', headingId);
      section.appendChild(h);
      section.appendChild(ul);
      self.groupsEl.appendChild(section);
      self.appendRows(section, ul, items, 0);
    });
    this.emptyEl.hidden = result.total > 0;
    this.container.setAttribute('data-count', String(result.total));
    this.container.appendChild(this.groupsEl);
    if (this.container.scrollTop !== scrollTop) this.container.scrollTop = scrollTop;
    if (this.onRender) this.onRender();
    const list = this;
    if (card && typeof card.syncList === 'function') card.syncList(function (value) { return list.rowFor(value); });
  };

  IocList.prototype.appendRows = function (section, ul, items, from) {
    const mode = this.display.mode;
    const to = Math.min(items.length, from + PAGE);
    const frag = document.createDocumentFragment();
    for (let i = from; i < to; i++) {
      const row = makeRow(items[i], mode, this.selection.has(items[i]));
      this.rows.push(row);
      frag.appendChild(row);
    }
    ul.appendChild(frag);
    const old = section.querySelector('.show-more');
    if (old) section.removeChild(old);
    if (to < items.length) {
      const rest = items.length - to;
      const more = el('button', 'show-more', 'Show ' + Math.min(rest, PAGE) + ' more (' + rest + ' hidden)');
      more.type = 'button';
      const self = this;
      more.addEventListener('click', function () {
        const firstNew = to;
        self.appendRows(section, ul, items, to);
        const next = ul.children[firstNew];
        if (next) next.focus();
      });
      section.appendChild(more);
    }
  };

  // Raw/Defanged re-renders values in place; no re-extraction.
  IocList.prototype.refreshMode = function (mode) {
    for (let i = 0; i < this.rows.length; i++) {
      this.rows[i].nxiValue.textContent = shown(this.rows[i].nxiIoc, mode);
    }
  };

  function makeStatus(node) {
    let timer = null;
    return function say(message, sticky) {
      root.clearTimeout(timer);
      node.textContent = message;
      if (!sticky) timer = root.setTimeout(function () { node.textContent = ''; }, STATUS_CLEAR_MS);
    };
  }

  // Clipboard: async API first; on absence or rejection, a temporary textarea and execCommand('copy').
  function fallbackCopy(text, doc) {
    if (!doc || !doc.body || typeof doc.createElement !== 'function') return false;
    const previous = doc.activeElement;
    const ta = doc.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.setAttribute('aria-hidden', 'true');
    ta.className = 'offscreen';
    doc.body.appendChild(ta);
    let ok = false;
    try {
      ta.select();
      ok = !!doc.execCommand('copy');
    } catch (e) {
      ok = false;
    }
    doc.body.removeChild(ta);
    if (previous && typeof previous.focus === 'function') previous.focus();
    return ok;
  }

  function copyText(text, env) {
    const scope = env || root;
    const nav = scope.navigator;
    const doc = scope.document;
    if (nav && nav.clipboard && typeof nav.clipboard.writeText === 'function') {
      let pending;
      try { pending = nav.clipboard.writeText(text); } catch (e) { return Promise.resolve(fallbackCopy(text, doc)); }
      return Promise.resolve(pending).then(
        function () { return true; },
        function () { return fallbackCopy(text, doc); }
      );
    }
    return Promise.resolve(fallbackCopy(text, doc));
  }

  function bindCopy(button, list, say) {
    button.addEventListener('click', function () {
      const n = list.result.total;
      if (!n) { say('Nothing to copy yet.'); return; }
      copyText(NXI.extract.format(list.result, list.display.mode)).then(function (ok) {
        say(ok ? 'Copied ' + n + (n === 1 ? ' IOC' : ' IOCs') + ' (' + list.display.mode + ')' : 'Copy failed: select the list and copy it manually.');
      });
    });
  }

  function bindMemo(memo, list, say) {
    let timer = null;
    let lastTotal = -1;
    function run() {
      if (!memo.value.trim()) list.added.clear(); // an emptied memo also clears the IOCs added from cards (ADR-0020 #4)
      const found = NXI.extract.extract(memo.value);
      list.show(found);
      if (found.total !== lastTotal) {
        lastTotal = found.total;
        say(found.total + (found.total === 1 ? ' IOC found' : ' IOCs found'), true);
      }
    }
    function wrap() {
      const w = memoWrap(memo.value.length);
      if (memo.getAttribute('wrap') !== w) memo.setAttribute('wrap', w);
    }
    memo.addEventListener('input', function () {
      wrap(); // synchronous, so a large paste is laid out unwrapped from its first frame
      root.clearTimeout(timer);
      timer = root.setTimeout(run, DEBOUNCE_MS);
    });
    if (memo.value) { wrap(); run(); }
  }

  // 'off' for a memo too large to soft-wrap cheaply, else 'soft' (ADR-0021).
  function memoWrap(length) { return typeof length === 'number' && length > NOWRAP_CHARS ? 'off' : 'soft'; }

  // ================================================================ auto-research (pure parts tested in node:vm; ADR-0024)
  // The delay actually used: below 1000 ms -> 1000; not a finite number -> 5000 (same rule as NXI.lookup.clampDelay).
  function autoDelay(v) {
    if (typeof v !== 'number' || !isFinite(v)) return 5000;
    return v < 1000 ? 1000 : v;
  }
  // "5 s", "1.5 s", "12 s".
  function seconds(ms) { return String(Math.round(ms / 100) / 10) + ' s'; }

  // The header notice for each state (§4.13): what leaves the page, and when.
  const NOTICE_CLICK = 'Clicking an IOC queries Google DNS, Shodan InternetDB, RIPEstat, RDAP registries, ipinfo and CIRCL. Pasted text never leaves this page.';
  function noticeText(live, auto, delayMs) {
    if (!live) return 'Live lookups are off: nothing leaves this page.';
    if (!auto) return NOTICE_CLICK;
    return 'Pasting starts background lookups of IPs, CIDRs and domains (one every ' + seconds(autoDelay(delayMs)) +
      ') at Google DNS, Shodan InternetDB, RIPEstat, RDAP registries and ipinfo; clicking a hash also queries CIRCL. ' +
      'Pasted text never leaves this page; only the IOCs do.';
  }

  // The IOCs auto-research takes from a rendered list result: extracted IPs, CIDRs and domains in list order, then the
  // added rows (ADR-0020) in list order. Hashes are left out here; reserved and invalid values are skipped by lookup.js.
  function autoTargets(result) {
    const r = result || EMPTY_RESULT;
    const rows = [];
    ['ips', 'cidrs', 'domains'].forEach(function (g) { (r[g] || []).forEach(function (ioc) { rows.push(ioc); }); });
    return rows.filter(function (ioc) { return !ioc.added; }).concat(rows.filter(function (ioc) { return !!ioc.added; }));
  }

  // The short cue beside the button: '' when idle, '3/14' while running, the pause note when paused.
  function progressText(status) {
    const s = status || {};
    if (s.paused) return s.reason === 'rate-limit' ? 'paused: Shodan rate limit' : 'paused';
    if (!s.active || !s.total) return '';
    return s.done + '/' + s.total;
  }

  // The header control, its progress cue and the notice. Live off always wins (ADR-0005): the control shows as
  // disabled (its own state kept) and nothing is prefetched. Every list render calls sync() (list.onRender).
  function bindAutoResearch(button, cue, notice, list, say) {
    const delay = autoDelay(AUTO_RESEARCH_DELAY_MS);
    const L = function () { return NXI.lookup; };
    const help = 'Auto-research: look up listed IPs, CIDRs and domains in the background, one every ' + seconds(delay);
    // Registered before bindBooleanPref's own listener, so a click on the disabled control changes nothing.
    button.addEventListener('click', function (e) {
      if (button.getAttribute('aria-disabled') === 'true') { e.stopImmediatePropagation(); say('Auto-research needs Live lookups on.'); }
    });
    const state = bindBooleanPref(button, KEYS.auto, AUTO_RESEARCH_DEFAULT === true);
    let announcedPause = false;
    function live() { return !!(NXI.prefs && NXI.prefs.live && NXI.prefs.live.on); }
    function showCue(status) {
      const text = live() && state.on ? progressText(status) : '';
      cue.textContent = text;
      cue.hidden = !text;
      if (status && status.paused && !announcedPause) {
        announcedPause = true;
        say('Auto-research paused: Shodan rate limit. Clicking an IOC still looks it up.');
      }
    }
    function sync() {
      const on = live();
      if (on) {
        button.removeAttribute('aria-disabled');
        button.title = help;
      } else {
        button.setAttribute('aria-disabled', 'true');
        button.title = 'Auto-research is unavailable while Live lookups is off';
      }
      notice.textContent = noticeText(on, state.on, delay);
      if (on && state.on && list.result.total) L().prefetch(autoTargets(list.result), { delayMs: delay });
      else L().cancelPrefetch();
      showCue(L().prefetchStatus());
    }
    button.setAttribute('aria-label', 'Auto-research');
    L().onPrefetch(showCue);
    button.addEventListener('click', sync);
    sync();
    state.sync = sync;
    return state;
  }

  // The custom header link from the settings at the top of this file: { label, url } or null when it should not appear.
  function customLink(label, url) {
    const text = typeof label === 'string' ? label.trim() : '';
    if (text.length < 2) return null;
    let href = null;
    try {
      const u = new URL(String(url));
      if (u.protocol === 'https:' || u.protocol === 'http:') href = u.href;
    } catch (e) { href = null; }
    return href ? { label: text, url: href } : null;
  }

  // Placed before the Live lookups button inside the header toggles group. A plain link: it makes no request itself.
  function bindCustomLink(group, before) {
    const link = customLink(CUSTOM_LINK_LABEL, CUSTOM_LINK_URL);
    if (!link || !group) return;
    const a = el('a', 'toggle custom-link', link.label);
    a.href = link.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.title = link.url;
    group.insertBefore(a, before || group.firstChild);
  }

  function rowOf(target) {
    return target && typeof target.closest === 'function' ? target.closest('li.ioc') : null;
  }

  // Keyboard opens anchor the card just right of the value text, at the row's top edge (R15).
  function rowAnchor(row) {
    const value = row.nxiValue && row.nxiValue.getBoundingClientRect ? row.nxiValue : row;
    const v = value.getBoundingClientRect();
    const r = row.getBoundingClientRect();
    return { x: Math.min(v.right, r.right), y: r.top };
  }

  // Row gestures (ADR-0019): left-click and Enter copy the value (current mode) and open the card; the checkbox and
  // Space toggle the selection only. Lookups start only on click/Enter (S2); never during extraction or selection.
  function bindRows(container, list, say, onSelect) {
    function copyRow(row) {
      const text = shown(row.nxiIoc, list.display.mode);
      copyText(text).then(function (ok) { say(ok ? 'Copied ' + text : 'Copy failed: select the value and copy it manually.'); });
    }
    function select(row, on) {
      list.selection.set(row.nxiIoc, on);
      row.nxiBox.checked = on;
      row.classList.toggle('is-selected', on);
      if (NXI.audio && typeof NXI.audio.click === 'function') NXI.audio.click(row.nxiIoc.type); // silent unless Sounds is on (B5)
      onSelect();
    }
    container.addEventListener('change', function (e) {
      const row = rowOf(e.target);
      if (row && row.nxiIoc && e.target === row.nxiBox) select(row, e.target.checked);
    });
    // ✕ or Delete/Backspace on an added row (ADR-0020): remove it, then keep keyboard focus on a neighbouring row.
    function removeRow(row, refocus) {
      const i = list.rows.indexOf(row);
      const next = list.rows[i + 1] || list.rows[i - 1] || null;
      const nextValue = next ? next.nxiIoc.value : null;
      const value = row.nxiIoc.value;
      if (!list.removeAdded(value)) return;
      say('Removed ' + value); // the re-render already updated the block message pane (onRender)
      const target = refocus && nextValue !== null ? list.rowFor(nextValue) : null;
      if (target) target.focus();
    }
    container.addEventListener('click', function (e) {
      if (e.button !== 0) return;
      const row = rowOf(e.target);
      if (!row || !row.nxiIoc || !container.contains(row)) return;
      if (e.target === row.nxiBox) return; // the checkbox selects only (its change event above)
      if (isLaunchClick(e.target)) return; // research button: a plain link, no copy, card or selection (§4.15)
      if (e.target.closest && e.target.closest('.added-remove')) { removeRow(row, false); return; } // never copies or opens
      copyRow(row); // first and synchronously, while the click still counts as a user gesture for the Clipboard API
      if (NXI.card.consumeToggle(row)) return; // this click's pointerdown just closed the same row's card
      NXI.card.open(row.nxiIoc, { x: e.clientX, y: e.clientY }, row);
    });
    container.addEventListener('keydown', function (e) {
      const del = e.key === 'Delete' || e.key === 'Backspace';
      if (e.key !== 'Enter' && e.key !== ' ' && !del) return;
      const row = rowOf(e.target);
      if (!row || row !== e.target || !row.nxiIoc) return;
      if (del) {
        if (!row.nxiIoc.added) return;
        e.preventDefault();
        removeRow(row, true);
        return;
      }
      e.preventDefault(); // Space would scroll the pane
      if (e.key === ' ') { select(row, !list.selection.has(row.nxiIoc)); return; }
      copyRow(row);
      NXI.card.open(row.nxiIoc, rowAnchor(row), row);
    });
    let lastRow = null;
    function blip(e) {
      const row = rowOf(e.target);
      if (row === lastRow) return;
      lastRow = row;
      if (row && row.nxiIoc) NXI.audio.hover(row.nxiIoc.type);
    }
    container.addEventListener('mouseover', blip);
    container.addEventListener('focusin', blip);
    container.addEventListener('mouseleave', function () { lastRow = null; });
  }

  // The preamble pane (a button) and its hover/focus popup. Everything is rebuilt from the selection on demand,
  // so the pane, its accessible name and the popup never hold a stale copy of the message.
  function bindPreamble(pane, tip, list, say) {
    const sel = list.selection;
    const head = preambleLine(PREAMBLE);
    const textEl = el('span', head ? 'preamble-text' : 'preamble-text is-empty', head || '(no preamble set)');
    const stateEl = el('span', 'preamble-state');
    pane.appendChild(textEl);
    pane.appendChild(stateEl);
    const tipText = el('pre', 'tip-text');
    const tipNote = el('p', 'tip-note', '(no IOCs selected)');
    tip.appendChild(tipText);
    tip.appendChild(tipNote);
    let anchor = null;

    function place() {
      const pos = NXI.card.positionCard(anchor, { w: tip.offsetWidth, h: tip.offsetHeight }, { w: root.innerWidth, h: root.innerHeight });
      tip.style.left = pos.x + 'px';
      tip.style.top = pos.y + 'px';
    }
    function fillTip() {
      const n = sel.count();
      tipText.textContent = sel.preview(PREAMBLE, list.display.mode, PREVIEW_CAP);
      tipText.hidden = !tipText.textContent;
      tipNote.hidden = n > 0;
    }
    function show(at) {
      anchor = at;
      fillTip();
      tip.hidden = false;
      place();
    }
    function hide() { anchor = null; tip.hidden = true; }
    function update() {
      const n = sel.count();
      stateEl.textContent = n === 0 ? 'No IOCs selected: tick IOCs to add them' : n + (n === 1 ? ' IOC' : ' IOCs') + ' selected \u00b7 click to copy';
      pane.setAttribute('data-count', String(n));
      pane.setAttribute('aria-label', 'Copy block message: ' + (head || 'no preamble') + ', ' + n + (n === 1 ? ' IOC' : ' IOCs'));
      if (anchor) { fillTip(); place(); }
    }

    pane.addEventListener('click', function () {
      const n = sel.count();
      if (!n) { say('No IOCs selected: tick the ones to block first.'); return; }
      const mode = list.display.mode;
      copyText(sel.message(PREAMBLE, mode)).then(function (ok) {
        say(ok ? 'Copied block message (' + n + (n === 1 ? ' IOC, ' : ' IOCs, ') + mode + ')' : 'Copy failed: hover the pane and copy the message manually.');
      });
    });
    pane.addEventListener('pointerenter', function (e) { show({ x: e.clientX, y: e.clientY }); });
    pane.addEventListener('pointermove', function (e) { if (anchor) { anchor = { x: e.clientX, y: e.clientY }; place(); } });
    pane.addEventListener('pointerleave', hide);
    pane.addEventListener('focus', function () {
      if (!pane.matches(':focus-visible')) return; // keyboard focus only; the pointer has its own anchor
      const r = pane.getBoundingClientRect();
      show({ x: r.left, y: r.bottom });
    });
    pane.addEventListener('blur', hide);
    pane.addEventListener('keydown', function (e) { if (e.key === 'Escape') hide(); });
    update();
    return update;
  }

  function init() {
    const byId = function (id) { return document.getElementById(id); };
    bindTheme(byId('toggle-theme'));
    bindCustomLink(byId('toggle-live').parentNode, byId('toggle-live'));
    NXI.prefs = {
      live: bindBooleanPref(byId('toggle-live'), KEYS.live, true),
      sound: bindBooleanPref(byId('toggle-sound'), KEYS.sound, false, ['\u266a', '\u2715']),
    };
    NXI.display = bindDisplayMode(byId('btn-raw'), byId('btn-defanged'));
    const say = makeStatus(byId('status'));
    const selection = createSelection();
    const added = createAdded();
    const list = new IocList(byId('iocs'), byId('iocs-empty'), say, NXI.display, selection, added);
    NXI.iocList = list;
    // IOCs added from cards, read-only (tests and QA). Cards add through NXI.iocList.addIocs (ADR-0020).
    NXI.added = {
      count: added.count,
      values: function () { return added.list().map(function (ioc) { return ioc.value; }); },
    };
    // The block message ("data-variable" of the request), read-only and recomputed on every read (ADR-0019).
    NXI.selection = {
      count: selection.count,
      values: function () { return selection.selected().map(function (ioc) { return ioc.value; }); },
      message: function () { return selection.message(PREAMBLE, NXI.display.mode); },
    };
    const updatePreamble = bindPreamble(byId('preamble'), byId('preamble-tip'), list, say);
    // Auto-research (ADR-0024): every list change (paste, edit, Add, ✕, emptied memo) re-syncs the background list.
    NXI.prefs.auto = bindAutoResearch(byId('toggle-auto'), byId('auto-progress'), byId('notice'), list, say);
    list.onRender = function () { updatePreamble(); NXI.prefs.auto.sync(); };
    NXI.display.onChange(function (mode) { list.refreshMode(mode); NXI.card.refreshMode(mode); updatePreamble(); });
    // Live lookups switched off (A5): drop queued requests; an open card shows the "Live lookups are off" note.
    // Back on: Auto-research (if on) restarts from the current list.
    byId('toggle-live').addEventListener('click', function () {
      if (!NXI.prefs.live.on) NXI.lookup.abortPending();
      NXI.prefs.auto.sync();
    });
    // Sounds: the AudioContext is created or resumed only on a user gesture while Sounds is on (R16).
    byId('toggle-sound').addEventListener('click', function () { NXI.audio.prime(); });
    document.addEventListener('pointerdown', function () { NXI.audio.prime(); }, true);
    document.addEventListener('keydown', function () { NXI.audio.prime(); }, true);
    const ver = byId('app-version');
    if (ver) ver.textContent = 'NXIOC Extractor v' + VERSION;
    bindCopy(byId('btn-copy'), list, say);
    bindMemo(byId('memo'), list, say);
    bindRows(byId('iocs'), list, say, updatePreamble);
  }

  NXI.app = {
    copyText: copyText, fallbackCopy: fallbackCopy, customLink: customLink, PAGE: PAGE,
    PREAMBLE: PREAMBLE, VERSION: VERSION, PREVIEW_CAP: PREVIEW_CAP,
    preambleLine: preambleLine, blockMessage: blockMessage, blockPreview: blockPreview, createSelection: createSelection,
    createAdded: createAdded, AUTO_RESEARCH_DEFAULT: AUTO_RESEARCH_DEFAULT, AUTO_RESEARCH_DELAY_MS: AUTO_RESEARCH_DELAY_MS,
    autoDelay: autoDelay, noticeText: noticeText, autoTargets: autoTargets, progressText: progressText,
    bindBooleanPref: bindBooleanPref, bindAutoResearch: bindAutoResearch, KEYS: KEYS, memoWrap: memoWrap, NOWRAP_CHARS: NOWRAP_CHARS, cidrSize: cidrSize, BROAD: BROAD,
    makeRow: makeRow, launchGroup: launchGroup, isLaunchClick: isLaunchClick,
  };
  if (root.document && typeof root.document.getElementById === 'function' && root.document.getElementById('memo')) init();
})(globalThis);
