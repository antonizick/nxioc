// NXI app.js: wiring: theme, preferences, memo input, IOC list rendering, Raw/Defanged/Copy all.
// Preferences only in localStorage (S4): nxi.theme, nxi.sound, nxi.live. DOM built with textContent only (S1).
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
  const PREVIEW_CAP = 20; // IOC lines shown in the hover popup; the clipboard always gets the full message
  const EMPTY_RESULT = { ips: [], domains: [], hashes: [], total: 0, truncated: false };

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
  // selected() returns them in list order (IPs, domains, hashes, as rendered), not click order.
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

  // One focusable row per IOC (Phase 05 delegates click/keydown on these). The checkbox comes first and is not a
  // tab stop (Space on the focused row toggles it); the value span is kept as li.nxiValue for refreshMode/rowAnchor.
  function makeRow(ioc, mode, selected) {
    const li = el('li', selected ? 'ioc is-selected' : 'ioc');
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
    li.nxiIoc = ioc;
    return li;
  }

  function IocList(container, emptyEl, status, display, selection) {
    this.container = container;
    this.emptyEl = emptyEl;
    this.status = status;
    this.display = display;
    this.selection = selection;
    this.onRender = null;
    this.result = EMPTY_RESULT;
    this.rows = [];
    this.groupsEl = null;
  }

  IocList.prototype.render = function (result) {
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
    if (this.onRender) this.onRender();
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
    container.addEventListener('click', function (e) {
      if (e.button !== 0) return;
      const row = rowOf(e.target);
      if (!row || !row.nxiIoc || !container.contains(row)) return;
      if (e.target === row.nxiBox) return; // the checkbox selects only (its change event above)
      copyRow(row); // first and synchronously, while the click still counts as a user gesture for the Clipboard API
      if (NXI.card.consumeToggle(row)) return; // this click's pointerdown just closed the same row's card
      NXI.card.open(row.nxiIoc, { x: e.clientX, y: e.clientY }, row);
    });
    container.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const row = rowOf(e.target);
      if (!row || row !== e.target || !row.nxiIoc) return;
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
    const list = new IocList(byId('iocs'), byId('iocs-empty'), say, NXI.display, selection);
    NXI.iocList = list;
    // The block message ("data-variable" of the request), read-only and recomputed on every read (ADR-0019).
    NXI.selection = {
      count: selection.count,
      values: function () { return selection.selected().map(function (ioc) { return ioc.value; }); },
      message: function () { return selection.message(PREAMBLE, NXI.display.mode); },
    };
    const updatePreamble = bindPreamble(byId('preamble'), byId('preamble-tip'), list, say);
    list.onRender = updatePreamble;
    NXI.display.onChange(function (mode) { list.refreshMode(mode); NXI.card.refreshMode(mode); updatePreamble(); });
    // Live lookups switched off (A5): drop queued requests; an open card shows the "Live lookups are off" note.
    byId('toggle-live').addEventListener('click', function () { if (!NXI.prefs.live.on) NXI.lookup.abortPending(); });
    // Sounds: the AudioContext is created or resumed only on a user gesture while Sounds is on (R16).
    byId('toggle-sound').addEventListener('click', function () { NXI.audio.prime(); });
    document.addEventListener('pointerdown', function () { NXI.audio.prime(); }, true);
    document.addEventListener('keydown', function () { NXI.audio.prime(); }, true);
    bindCopy(byId('btn-copy'), list, say);
    bindMemo(byId('memo'), list, say);
    bindRows(byId('iocs'), list, say, updatePreamble);
  }

  NXI.app = {
    copyText: copyText, fallbackCopy: fallbackCopy, customLink: customLink, PAGE: PAGE,
    PREAMBLE: PREAMBLE, PREVIEW_CAP: PREVIEW_CAP,
    preambleLine: preambleLine, blockMessage: blockMessage, blockPreview: blockPreview, createSelection: createSelection,
  };
  if (root.document && typeof root.document.getElementById === 'function' && root.document.getElementById('memo')) init();
})(globalThis);
