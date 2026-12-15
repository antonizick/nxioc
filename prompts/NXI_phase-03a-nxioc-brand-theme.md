# NXI Phase 03a: NXIOC branding & Nx theme

**Model:** Opus 5.5 (`/model claude-opus-5-5`) · **Depends on:** 03 · **Branch:** `phase-03a-nxioc-brand-theme` · **Worktree:** `../nxioc-phase-03a` · **Gate:** review

Nick tried the Phase 03 build and asked for two things: rename the product to **NXIOC Extractor** in all repo documentation and UI, and make the page's theme, feel and subtle animations mirror his Nx-Bookmarks page. This replaces the sketch's charcoal/green/orange palette (spec R17, A3's "orange") with the Nx look, so it needs a spec amendment and an ADR.

## Read first
`CLAUDE.md`, `prompts/NXI_shared-instructions.md`, spec §1, §4.1 (A3, A7), §4.2 (R16, R17, R18), §4.3 (S1, S4). ADR-0003, ADR-0007, ADR-0010, ADR-0011. Phase Log for 02 and 03. The reference page (read only, never edit): `/home/nick/Documents/03 Areas/bookmarks-site/index.html`, `style.css`, `fx.js`. **Parallel note:** Phase 04 may run at the same time; it owns `src/links.js`, `src/lookup.js`, `tests/lookup*`/`links*`. Do not touch them.

## Nick's request (verbatim intent, 2026-12-15 13:28 CST)
> Please update all of the coded documentation to brand it as NXIOC Extractor. Also have the theme feel and tone of the page even the subtle animations mirror the page I have here: /home/nick/Documents/03 Areas/bookmarks-site/index.html

## Decisions already made
ADR-0013 (this phase): product name **NXIOC Extractor**; the Nx-Bookmarks visual language supersedes the sketch palette in R17 and the "orange" in A3 (the three buttons keep their Raw / Defanged / Copy all roles). The project prefix stays `NXI`; repo folder stays `nxioc`.

## Goal
The app reads as a sibling of Nx-Bookmarks: same palette (light `#f4f6fa` / accent `#3b6cf6`; dark `#12151d` / accent `#7a9bff`), glass header with blur and the glowing accent line, glowing title in dark mode, panel cards with 10 px radius and the hover lift, pill-shaped inputs and bordered buttons, and the animated canvas background (grid, drifting linked particles, pointer halo and links, slow scan line), all under the existing CSP, `file://` delivery and reduced-motion rules.

## What exists (verified 2026-12-15 13:28 CST; re-check before relying on it)
- Brand strings: `index.html` (`<title>`, `h1.app-name`), `README.md`, `NOTICE`, `CLAUDE.md`, `NXI_IMPLEMENTATION_PLAN.md` title, `docs/NXI_SPECIFICATION.md` title, `.claude/commands/phase.md` and `phase-add.md`, `prompts/NXI_phase-08-release.md` (tag message), `samples/NXI_mixed-sample.txt` line 1 (the golden test does not read that line). Verbatim source quotes (`/ioc-extractor` in the brief) and history (Phase Log entries, ADR bodies) are not rebranded.
- `src/styles.css`: Phase 02 variables `--bg --pane --pane-border --text --muted --btn --btn-pressed --btn-text --toggle --toggle-on --toggle-text --link --focus`; `scripts/contrast.mjs` reads them by name.
- `scripts/check.mjs`: script order `tlds → extract → links → lookup → card → audio → app`; every `src/*.js` must be loaded.
- The reference `fx.js` also plays sounds (on by default). NXI keeps sounds off by default (R16, Phase 05 owns `audio.js`); this phase only notes the reference blip voices for Phase 05.

## Tasks
1. **Rebrand** every living document and the UI to "NXIOC Extractor" (title, header, README, NOTICE, CLAUDE.md, plan and spec titles, command descriptions, release tag message, sample header, vault note prose). Keep `NXI` as the document prefix.
2. **Palette and components** in `src/styles.css`: adopt the reference variables (`--bg --panel --text --muted --accent --accent-soft --border --radius --glass`) for both themes; restyle header (sticky glass, `backdrop-filter`, accent gradient line, accent title with dark glow), panes as panels, memo and toggles like the reference inputs/buttons, the three action buttons as accent buttons (pressed = solid accent, others = soft accent), IOC rows like menu nodes (hover `--accent-soft`), chips like the reference count pills, the card-hover lift (`translateY(-2px)`, accent border, soft shadow, 120 ms). Every colour stays a custom property.
3. **Background animation** `src/fx.js` → `NXI.fx`: port the reference canvas (grid 60 px, 40–120 particles by area, links under 120 px, pointer push and links within 150 px, halo, scan line), reading `--accent`/`--muted` and following theme changes. Classic IIFE, no DOM work at load unless `#bg-fx` exists; does nothing under `prefers-reduced-motion: reduce`; pauses while the tab is hidden. Add `<canvas id="bg-fx" aria-hidden="true">` and load `fx.js` last; update `scripts/check.mjs`'s order.
4. **Contrast:** rework `scripts/contrast.mjs` pairs for the new variables (text, muted, accent text, button text on accent and soft accent, focus); nudge a value only where AA fails, and record any nudge.
5. **Phase 05 handoff:** note in its prompt that the card uses `--panel/--border/--radius/--glass`, and that the reference blips are hover 1500→2100 Hz sine 50 ms and click 700→380 Hz triangle 110 ms + 2600→1800 Hz sine 30 ms (still default OFF).
6. Re-verify in Chromium and Brave over `file://`: zero console errors, zero network requests, golden list still renders, reduced-motion disables the canvas, both themes screenshotted.

## Out of scope
Sounds (Phase 05), the card (05), README content beyond the name (06).

## Tests
Existing 22 tests and 7 gates pass; add a test that `src/fx.js` loads in `node:vm` without a DOM; contrast all AA.

## Acceptance criteria
- Every living doc and the page say "NXIOC Extractor".
- Side by side with Nx-Bookmarks, the palette, header, buttons, hover motion and background animation match in both themes.
- No new CSP exceptions, no network requests, reduced motion respected, contrast AA.

## Phase-specific docs
Spec amendment (R17/A3 superseded), ADR-0013, `docs/NXI_ARCHITECTURE.md` (themes, `fx.js`), THIRD_PARTY_NOTICES (the look is adapted from Nick's own Nx-Bookmarks page; no third-party assets), CHANGELOG, vault note. Then the standard close-out checklist.
