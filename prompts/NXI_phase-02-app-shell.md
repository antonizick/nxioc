# NXI Phase 02: App shell, themes & quality gates

**Model:** Sonnet 5.5 (`/model claude-sonnet-5-5`) · **Depends on:** 01 · **Branch:** `phase-02-app-shell` · **Gate:** auto

## Read first
`CLAUDE.md`, `prompts/NXI_shared-instructions.md` (§2 layout, §3 conventions), and the spec sections §1 (sketch `docs/NXI_source-sketch.png`, look at it), §3, §4.1 (A3, A5, A7), §4.2 (R14, R16, R17, R18), §4.3 (S1, S3, S4). ADR-0003, ADR-0005, ADR-0007, ADR-0010. Phase Log entry for Phase 01.

## Goal
`index.html` opens by double-click and shows the sketch's layout: memo pane, IOC pane, the three orange buttons, and header controls for theme, audio and live lookups. Every `src/` file exists as a stub in its final load order. The quality gates (`node --test tests/`, `node scripts/check.mjs`) run in CI. Phases 03 and 04 can then work **in parallel** without touching `index.html`'s structure.

## Tasks
1. **`index.html`:** `<!doctype html>`, `lang="en"`, the meta CSP from spec R18, a `<title>`, `src/styles.css`, then classic `<script src>` tags in the order `src/tlds.js, src/extract.js, src/links.js, src/lookup.js, src/card.js, src/audio.js, src/app.js` (`defer`). Structure:
   - header: app name, the **third-party notice** (one line, per A5: "Clicking an IOC queries Google DNS, Shodan InternetDB, RIPEstat, RDAP registries, ipinfo and CIRCL"; adjust in Phase 06), toggles **Live lookups** (default on), **Sounds** (default off) and **Theme** (dark/light), each a `<button aria-pressed>`;
   - main: a `<textarea id="memo">` with a label ("Paste text"); the IOC pane `<section id="iocs" aria-live="polite">` with an empty-state message; and the button column: **Raw**, **Defanged** (a toggle pair, `aria-pressed`, Raw active by default) and **Copy all**, in orange per the sketch;
   - a single hidden `<div id="card-root">` for the popover (Phase 05).
   Responsive: three columns on wide screens, stacked under about 900 px.
2. **`src/styles.css`:** colour custom properties for dark (default; the sketch's charcoal, green panes and orange buttons, toned for readability) and light themes via `[data-theme]` on `<html>`; system font stack and a monospace stack (no web fonts, S4); focus-visible rings; `prefers-reduced-motion` block (R16); placeholder classes for card, skeleton and type chips that later phases fill in. Every text and background pair meets WCAG AA (check the contrast numerically and record it).
3. **Stubs:** each `src/*.js` is an IIFE with a two-line header comment that attaches its namespace to `globalThis.NXI` (`NXI.extract = { extract(){return {ips:[],domains:[],hashes:[]}}, defang(v){return v} }`, `NXI.links`, `NXI.lookup`, `NXI.card`, `NXI.audio`), with no DOM access at load time except in `app.js`. `src/tlds.js` sets `NXI.TLDS = new Set([])` (Phase 03 generates it).
4. **`src/app.js` (shell only):** theme init (saved choice, else `prefers-color-scheme`), the three header toggles persisted in `localStorage` under `nxi.theme`, `nxi.sound`, `nxi.live` (S4: preferences only), and the Raw/Defanged toggle state (`aria-pressed`). The memo `input` listener is debounced 150 ms and calls `NXI.extract.extract(text)`; rendering the list is Phase 03's job, so it only logs a count to a `data-count` attribute.
5. **`scripts/check.mjs`** (Node built-ins only; exit 1 on any failure; one line per check):
   - forbidden APIs in `src/*.js` and `index.html`, ignoring comments: `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval(`, `new Function`, `import `/`export ` statements, `XMLHttpRequest`, `WebSocket`, `sendBeacon`, `console.log` (allow `console.warn`/`error` only behind a `NXI.debug` flag);
   - `fetch(` only in `src/lookup.js` (S3);
   - `index.html`: has the CSP meta tag (exact policy string from R18 or the ADR-0010 outcome), no inline `<script>` content, no inline `style=` attributes or `on*=` handlers, no external `src`/`href` (http/https);
   - every `target="_blank"` in `src/` and `index.html` is paired with `rel="noopener noreferrer"` (S5); in JS, check `.target = '_blank'` has `.rel = 'noopener noreferrer'` in the same function;
   - `localStorage` keys used are only `nxi.theme`, `nxi.sound`, `nxi.live`;
   - every `src/*.js` compiles (`new vm.Script`); no `package.json` `dependencies`/`devDependencies`;
   - line budget: print total lines of `src/*.js` (informational).
6. **`tests/helpers.mjs`:** `loadNXI(files)` reads the given `src/` files into one fresh `vm` context (with `globalThis`) and returns `context.NXI`. `tests/shell.test.mjs` asserts the namespaces exist and the stubs return the documented shapes. Remove the `if [ -e … ]` guards from CI.
7. **CSP over `file://` (ADR-0010):** open `index.html` from `file://` in Chromium and Brave (Claude in Chrome tools, or ask Nick). Confirm the stylesheet and all seven scripts load with **zero CSP errors** in the console, the toggles work, and preferences survive a reload (Chromium gives `file://` pages `localStorage`; if Brave does not, record it and fall back to in-memory). Mark ADR-0010 Accepted, or supersede it with the working policy.

## Out of scope
Extraction logic and list rendering (03), lookups and links (04), the card (05), sounds beyond the stub (05).

## Tests
`node --test tests/` passes. `node scripts/check.mjs` passes, and **fails** when you temporarily add `el.innerHTML = x` to a stub and a `fetch(` to `card.js` (show both outputs in the Phase Log, then revert).

## Acceptance criteria
- Double-clicking `index.html` in Chromium and Brave shows the three-pane layout in dark mode by default, with zero console errors, matching the sketch's arrangement (record a screenshot path under `docs/` only if it contains no personal data).
- Theme, Sounds and Live lookups toggles persist across reloads; Raw/Defanged is a working two-state toggle.
- Both gates pass locally and in CI.

## Phase-specific docs
`docs/NXI_ARCHITECTURE.md` (file layout, load order, namespace, gates), CONTRIBUTING (running the checks), CHANGELOG, ADR-0010 status. Then the standard close-out checklist.
