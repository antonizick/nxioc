// NXI app.js: shell wiring: theme, preferences, Raw/Defanged toggle, memo input (list rendering is Phase 03).
// Preferences only in localStorage (S4): nxi.theme, nxi.sound, nxi.live.
(function (root) {
  'use strict';
  const NXI = (root.NXI = root.NXI || {});
  const KEYS = { theme: 'nxi.theme', sound: 'nxi.sound', live: 'nxi.live' };
  const DEBOUNCE_MS = 150;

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

  function applyTheme(theme, button) {
    document.documentElement.setAttribute('data-theme', theme);
    button.textContent = 'Theme: ' + theme;
    button.setAttribute('aria-pressed', String(theme === 'light'));
  }

  function bindBooleanPref(button, key, defaultValue) {
    const saved = readPref(key);
    const state = { on: saved === null ? defaultValue : saved === 'true' };
    button.setAttribute('aria-pressed', String(state.on));
    button.addEventListener('click', function () {
      state.on = !state.on;
      button.setAttribute('aria-pressed', String(state.on));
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

  function bindDisplayMode(raw, defanged) {
    const state = { mode: 'raw' };
    function set(mode) {
      state.mode = mode;
      raw.setAttribute('aria-pressed', String(mode === 'raw'));
      defanged.setAttribute('aria-pressed', String(mode === 'defanged'));
    }
    raw.addEventListener('click', function () { set('raw'); });
    defanged.addEventListener('click', function () { set('defanged'); });
    return state;
  }

  function bindMemo(memo, iocs) {
    let timer = null;
    memo.addEventListener('input', function () {
      root.clearTimeout(timer);
      timer = root.setTimeout(function () {
        const found = NXI.extract.extract(memo.value);
        iocs.setAttribute('data-count', String(found.ips.length + found.domains.length + found.hashes.length));
      }, DEBOUNCE_MS);
    });
  }

  function init() {
    const byId = function (id) { return document.getElementById(id); };
    bindTheme(byId('toggle-theme'));
    NXI.prefs = {
      live: bindBooleanPref(byId('toggle-live'), KEYS.live, true),
      sound: bindBooleanPref(byId('toggle-sound'), KEYS.sound, false),
    };
    NXI.display = bindDisplayMode(byId('btn-raw'), byId('btn-defanged'));
    bindMemo(byId('memo'), byId('iocs'));
  }

  init();
})(globalThis);
