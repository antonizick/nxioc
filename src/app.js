// NXI app.js: wiring: theme, preferences, memo input, IOC list rendering, Raw/Defanged/Copy all.
// Preferences only in localStorage (S4): nxi.theme, nxi.sound, nxi.live. DOM built with textContent only (S1).
//
// ===== Custom header link (edit these two lines) ================================================
// A button shown to the left of "Live lookups" that opens CUSTOM_LINK_URL in a new tab.
// It is hidden when CUSTOM_LINK_LABEL has fewer than 2 characters (after trimming), and also when
// CUSTOM_LINK_URL is not an absolute http(s) URL. Example: 'Runbook' and 'https://wiki.example.com/soc'.
const CUSTOM_LINK_LABEL = '';
const CUSTOM_LINK_URL = '';
// ================================================================================================
(function (root) {
  'use strict';
  const NXI = (root.NXI = root.NXI || {});
  const KEYS = { theme: 'nxi.theme', sound: 'nxi.sound', live: 'nxi.live' };
  const DEBOUNCE_MS = 150;
  const PAGE = 500; // rows rendered per group before "Show N more" (ADR-0011)
  const STATUS_CLEAR_MS = 4000;
  const GROUPS = [['ips', 'IP addresses'], ['domains', 'Domains'], ['hashes', 'Hashes']];
  const TYPE_LABELS = { ipv4: 'IPv4', ipv6: 'IPv6', domain: 'domain', md5: 'MD5', sha1: 'SHA-1', sha256: 'SHA-256' };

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
    return mode === 'defanged' ? NXI.extract.defang(ioc) : ioc.value;
  }

  // One focusable row per IOC (Phase 05 delegates click/keydown on these).
  function makeRow(ioc, mode) {
    const li = el('li', 'ioc');
    li.tabIndex = 0;
    li.setAttribute('data-value', ioc.value);
    li.setAttribute('data-type', ioc.type);
    li.appendChild(el('span', 'ioc-value', shown(ioc, mode)));
    li.appendChild(el('span', 'chip', TYPE_LABELS[ioc.type] || ioc.type));
    if (ioc.reserved) {
      li.setAttribute('data-reserved', ioc.reserved);
      const mark = el('span', 'marker', 'private/reserved');
      mark.title = ioc.reserved;
      li.appendChild(mark);
    }
    li.nxiIoc = ioc;
    return li;
  }

  function IocList(container, emptyEl, status, display) {
    this.container = container;
    this.emptyEl = emptyEl;
    this.status = status;
    this.display = display;
    this.result = { ips: [], domains: [], hashes: [], total: 0, truncated: false };
    this.rows = [];
    this.groupsEl = null;
  }

  IocList.prototype.render = function (result) {
    this.result = result;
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
      const h = el('h3', 'ioc-group-title', g[1] + ' (' + items.length + ')');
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
  };

  IocList.prototype.appendRows = function (section, ul, items, from) {
    const mode = this.display.mode;
    const to = Math.min(items.length, from + PAGE);
    const frag = document.createDocumentFragment();
    for (let i = from; i < to; i++) {
      const row = makeRow(items[i], mode);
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
      this.rows[i].firstChild.textContent = shown(this.rows[i].nxiIoc, mode);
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
      const found = NXI.extract.extract(memo.value);
      list.render(found);
      if (found.total !== lastTotal) {
        lastTotal = found.total;
        say(found.total + (found.total === 1 ? ' IOC found' : ' IOCs found'), true);
      }
    }
    memo.addEventListener('input', function () {
      root.clearTimeout(timer);
      timer = root.setTimeout(run, DEBOUNCE_MS);
    });
    if (memo.value) run();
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
    const value = row.firstChild && row.firstChild.getBoundingClientRect ? row.firstChild : row;
    const v = value.getBoundingClientRect();
    const r = row.getBoundingClientRect();
    return { x: Math.min(v.right, r.right), y: r.top };
  }

  // Lookups start only here, on a click or Enter/Space on a row (S2); never during extraction.
  function bindCard(container) {
    container.addEventListener('click', function (e) {
      if (e.button !== 0) return;
      const row = rowOf(e.target);
      if (!row || !row.nxiIoc || !container.contains(row)) return;
      if (NXI.card.consumeToggle(row)) return; // this click's pointerdown just closed the same row's card
      NXI.card.open(row.nxiIoc, { x: e.clientX, y: e.clientY }, row);
    });
    container.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const row = rowOf(e.target);
      if (!row || row !== e.target || !row.nxiIoc) return;
      e.preventDefault(); // Space would scroll the pane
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
    const list = new IocList(byId('iocs'), byId('iocs-empty'), say, NXI.display);
    NXI.iocList = list;
    NXI.display.onChange(function (mode) { list.refreshMode(mode); NXI.card.refreshMode(mode); });
    // Live lookups switched off (A5): drop queued requests; an open card shows the "Live lookups are off" note.
    byId('toggle-live').addEventListener('click', function () { if (!NXI.prefs.live.on) NXI.lookup.abortPending(); });
    // Sounds: the AudioContext is created or resumed only on a user gesture while Sounds is on (R16).
    byId('toggle-sound').addEventListener('click', function () { NXI.audio.prime(); });
    document.addEventListener('pointerdown', function () { NXI.audio.prime(); }, true);
    document.addEventListener('keydown', function () { NXI.audio.prime(); }, true);
    bindCopy(byId('btn-copy'), list, say);
    bindMemo(byId('memo'), list, say);
    bindCard(byId('iocs'));
  }

  NXI.app = { copyText: copyText, fallbackCopy: fallbackCopy, customLink: customLink, PAGE: PAGE };
  if (root.document && typeof root.document.getElementById === 'function' && root.document.getElementById('memo')) init();
})(globalThis);
