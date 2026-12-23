# NXI Phase 08c: Research buttons on every IOC row

**Model:** Opus 5.5 (`/model claude-opus-5-5`) · **Depends on:** 08b · **Branch:** `phase-08c-row-launch-buttons` · **Worktree:** `../nxioc-phase-08c` · **Gate:** review

Today the VirusTotal, IPinfo and (from Phase 08b) AbuseIPDB launch buttons sit only in the card footer, so an analyst who just wants an IOC's VirusTotal page must click the row, wait for the card and then click again. Nick wants these research buttons **in line with each IOC, at the far right of its row**, always visible, so one click opens the page. The card keeps its own buttons. This phase was inserted after 08b because it reuses 08b's `NXI.links.abuseipdb` builder, so rows show all three sites from the start. It can overlap Phase 08a (auto-research): both edit `src/app.js` and `src/styles.css`, but in different areas (header and scheduler vs. row rendering). Whichever merges second resolves the small overlap.


> **Note from Phase 08a (auto-research, merged first):** Auto-research is on by default, so a fresh browser starts background lookups after a paste. `scripts/qa_browser.mjs` presets `nxi.auto=false` for every scenario except `auto`, so `links`, `static`, `matrix` and friends still measure click-only behaviour; in a manual browser check, untick **Auto-research** first, or a "0 requests" check will see background traffic. The header `.toggles` group now also holds `#toggle-auto` and `span#auto-progress` (after `#toggle-live`); `src/app.js` has an Auto-research block in its settings and `bindAutoResearch`; `src/styles.css` has `.toggle.check`, `.toggle[aria-disabled]` and `.auto-progress` after `.toggle.icon`. `NXI.lookup` gained `prefetch`/`cancelPrefetch`/`prefetchStatus`/`onPrefetch` (spec §4.13).
## Read first
`CLAUDE.md`, `prompts/NXI_shared-instructions.md`, the spec §2.2, §4.2 (R2, R6, R15, R17), §4.3 (S1, **S5**), §4.8 (D2, D3), **§4.9 E2–E4** (row gestures), §4.10 F1, F3–F5 (added rows, ✕), §4.12 H3, H6, and §4.14 (AbuseIPDB, written by Phase 08b). ADR-0011 (paging), **ADR-0016** (brand colours, AA), **ADR-0017** (`KEEP_OPEN` dismissal), **ADR-0019** (click copies and opens the card), ADR-0020, ADR-0022, ADR-0025 and **ADR-0026** (this phase's decisions). Phase Log entries for 06a, 06b, 07 and 08b. `docs/NXI_ARCHITECTURE.md` (list rendering, card), `docs/NXI_THREAT_MODEL.md` T6, `docs/NXI_QA.md` (§4 launch links, §8 keyboard/a11y), `docs/NXI_USER-GUIDE.md`.

## Nick's request (verbatim intent, 2026-12-23 08:20 CST)
> Can we change the layout of the screen so that on the right side in line with the IOCs on the far right are the research buttons are available without clicking into the popup window for each IOC ?

Intake answers (2026-12-23 08:28 CST): "Always visible"; "Compact, brand accent"; placement "After 08b, as 08c".

Numbered items:
1. **Row buttons.** Each IOC row ends, at its far right, with the research (launch) buttons its type has: VirusTotal, IPinfo, AbuseIPDB, exactly the set the card footer shows for that IOC.
2. **Always visible**, without hovering or opening the card.
3. **Look:** compact buttons with short labels and a brand-colour accent, readable in both themes.

## Decisions already made
- [ADR-0026](../docs/NXI_DECISIONS.md#adr-0026-research-buttons-on-every-ioc-row) (intake, 2026-12-23 08:28 CST, Nick):
  1. every row shows its type's launch buttons at the far right, always visible, and the card footer keeps its buttons;
  2. compact buttons labelled **VT**, **IPinfo** and **AbuseIPDB** in the theme's text colour with a brand-colour accent (border or stripe), not solid brand fills, because the IPinfo pair passes AA only as large text (ADR-0016);
  3. placed after 08b, so rows include AbuseIPDB.
- S5 and T6 apply unchanged: URLs come only from `NXI.links.vt/ipinfo/abuseipdb` (fixed templates, the raw validated value), with `target="_blank" rel="noopener noreferrer"`.

## Goal
Nick pastes the sample. Every IP row ends with `VT · IPinfo · AbuseIPDB`, every domain row with `VT · AbuseIPDB`, every hash row with `VT`, and a CIDR row with whichever range pages exist (IPinfo for IPv4 /8, /16 and /24, plus AbuseIPDB for the lengths 08b verified). The buttons line up in one right-hand column down the list. Clicking **VT** on `8.8.8.8` opens `https://www.virustotal.com/gui/ip-address/8.8.8.8` in a new tab. It does **not** copy the row, open the card or toggle selection, and the page makes no request. In Defanged mode the row text shows `8.8.8[.]8` but the link still uses the raw value. Clicking elsewhere on the row still copies and opens the card as today.

## What exists (verified 2026-12-23 08:28 CST; re-check before relying on it, especially after 08b merges)
- `src/app.js`:
  - `makeRow(ioc, mode, selected)` (`app.js:271`) builds `li.ioc` (`tabIndex 0`, `data-value`, `data-type`) with, in order: checkbox `input.ioc-select` (`tabIndex -1`), `span.ioc-value`, `span.chip`, optional `span.marker` (private/reserved), `span.broad-marker` (CIDR), and for added rows `span.added-marker` plus `button.added-remove` ✕ (`tabIndex -1`, `margin-left: auto`, so it is the rightmost item today).
  - List click delegation (`app.js:587`): the checkbox returns early, `.added-remove` removes and returns, otherwise `copyRow(row)` then `NXI.card.open`. A click on a link inside the row would **copy and open the card** unless it is excluded the same way.
  - Keydown (`app.js:597`) acts only when `row === e.target` (Enter copies and opens, Space selects, Delete removes added rows). Hover blips run on `mouseover`/`focusin`.
  - Re-renders: paging (500 rows per group, ADR-0011), Raw/Defanged switching updates `li.nxiValue` text, and selection and added rows re-render via `IocList`.
- `src/card.js`:
  - `KEEP_OPEN = '.actions, .toggles, .ioc-select, .preamble-pane, .added-remove'` (`card.js:26`): pointerdown on these keeps an open card.
  - `buildModel` builds `links` from `NXI.links` (`card.js:346`; after 08b also `abuseipdb`). `launch(href, cls, text)` (`card.js:386`) builds the footer anchors (it is not exported).
- `src/links.js`: `NXI.links.vt`, `ipinfo` (CIDR range pages only for IPv4 /8, /16, /24) and, after 08b, `abuseipdb`. All return `null` when there is no page, and all are pure.
- `src/styles.css`:
  - `.ioc` is `display:flex; flex-wrap:wrap` (`styles.css` "IOC list" block), so buttons would wrap under long values unless the row layout changes.
  - The middle column is `minmax(0, 1fr)` beside the memo (`.layout`, three columns; one column below 900 px).
  - Brand variables `--vt-bg/--vt-fg`, `--ipinfo-bg/--ipinfo-fg` (plus 08b's AbuseIPDB pair). `.launch` is sized for the card (1.2rem bold, `flex: 1 1 9rem`): do not reuse it as-is for rows.
- `scripts/check.mjs:75-86` checks `target="_blank"` against `rel="noopener noreferrer"` (including `.target = '_blank'` in JS); `scripts/contrast.mjs` checks colour pairs. `scripts/qa_browser.mjs` `links` and `a11y` scenarios.
- Long lists: a group renders up to 500 rows, so up to about 1,500 extra anchors per group. Phase 07 measured the paste-to-list timing (R7, QA perf section): re-measure.

## Tasks
1. **Shared builder.** Make one place that lists an IOC's launch links in footer order, VirusTotal, IPinfo, AbuseIPDB (default `NXI.links.all(ioc)` → `[{ id, label, long, href }]`, pure, in `src/links.js`). Have both the card footer and the rows use it, so they can never disagree. Keep the card's look unchanged.
2. **Row buttons** (`src/app.js` `makeRow`): append a `span.row-launch` group as the row's **last** item, holding one `a.row-launch-btn.row-launch-<id>` per link: `href` from the builder (raw value, never the defanged text, R2), `target="_blank"`, `rel="noopener noreferrer"`, visible text `VT` / `IPinfo` / `AbuseIPDB`, and `aria-label` and `title` such as "Open 8.8.8.8 on VirusTotal (new tab)". Use `textContent` only (S1). Reserved IOCs keep their buttons (R6: a navigation, not a request). Added rows: the ✕ moves to just **before** the launch group, so the group stays the rightmost column on every row.
3. **Gestures** (`src/app.js`, `src/card.js`):
   - In the list's click handler, a click inside `.row-launch` returns before `copyRow` and `card.open`. The browser's own navigation does the work: no copy, no card, no selection, no click voice.
   - Add `.row-launch` to `KEEP_OPEN`, so an open card stays open (ADR-0017 pattern; record it).
   - Middle-click and Ctrl/⌘-click must work as normal links: the handler already ignores `e.button !== 0`, so do not `preventDefault` on modified clicks.
   - Keyboard (default): the row buttons are `tabIndex -1` like the checkbox and ✕, so a long list does not gain three Tab stops per row. Keyboard users still reach every button through the card (Enter). Screen readers see real links with clear names. Record this, or a better pattern you choose (for example arrow keys inside a focused row), in the ADR-0026 addendum.
4. **Layout** (`src/styles.css`): the buttons line up in **one right-hand column** down the list. Default: the row becomes a grid or flex row whose value area shrinks and wraps (`min-width: 0`, `overflow-wrap: anywhere`) while `.row-launch` is `flex: none` and pushed right (`margin-left: auto`). Give the group a fixed slot width per position (VT, IPinfo, AbuseIPDB), so a domain's `VT` lines up with an IP's `VT` and an empty slot stays empty. Check the 64-character SHA-256 rows, long domains, IPv6, CIDR markers, added rows, and selected and added fills. Under 900 px (one column) the group may wrap under the value, but must stay right-aligned. No horizontal scrollbar in the IOC pane at 1280 px and 1400 px wide.
5. **Look** (ADR-0026 #2): compact (about 0.75rem text, 2–4 px by 6–8 px padding, the chip's radius), label in `var(--text)` (or `--muted`, brightening on hover), and a brand accent: a 1–2 px border or a left stripe in `--vt-bg`, `--ipinfo-bg` or `--abuseipdb-bg` (from 08b). Add a visible focus ring and the hover lift used elsewhere (none under reduced motion). The label must meet **AA 4.5:1** against the row backgrounds it sits on in both themes: `--panel`, `--accent-soft` on hover, `--selected`, `--added-soft`. The brand border must meet **3:1** against the panel (WCAG non-text contrast). If a brand colour fails that in one theme, use a stripe width or a neutral border plus a brand dot, and record it. Add every pair to `scripts/contrast.mjs`. Never a verdict colour (red, amber, green).
6. **Performance and limits:** re-measure the time to render the golden sample and a 500-row group, and the 2 MiB paste longest task (QA perf method), before and after. Keep the list's render cost acceptable (target: within 20 % of today, or explain). Anchors are built only for rendered rows ("Show N more" builds the rest on demand, as now).
7. **QA** in Chromium and Brave over `file://`, recorded in a new `docs/NXI_QA.md` section with screenshots:
   - each type's row buttons and their final URLs match the card footer's (extend `qa_browser.mjs links` to click row buttons);
   - row-button clicks: 0 requests from the page, no clipboard write, no card, the open card stays open, new tab with `window.opener === null`;
   - Defanged mode keeps raw URLs; the alignment holds in both themes, at 1400 px, 1280 px and under 900 px;
   - the keyboard pass (Tab order unchanged, links reachable by screen reader);
   - contrast.

## Out of scope
Changing the card footer's look or removing its buttons; new link-out sites; per-row lookups or indicator colours on rows (08a is the background research); customising which buttons show (a later `/phase-add` could add a settings constant); logos or images (none are bundled, THIRD_PARTY_NOTICES).

## Tests
`node --test tests/` (report counts), `node scripts/check.mjs`, `node scripts/contrast.mjs`, `node scripts/update_tlds.mjs --check`. New or updated:
- `links.test.mjs`: `NXI.links.all` per type (IPv4, IPv6, domain, each hash, CIDR verified and unverified lengths, reserved) in footer order;
- `app.test.mjs`: `makeRow` puts the launch group last (after ✕ on added rows), with `href` raw in both modes, `rel`/`target` and names;
- click delegation: a launch click does not copy, open the card or select;
- `card.test.mjs`: the footer built from the same builder (unchanged output) and `KEEP_OPEN` includes `.row-launch`;
- `hostile.test.mjs`: row hrefs keep the host and segment rules;
- `shell.test.mjs` if the list markup is pinned.

CI green.

## Acceptance criteria
- Every IOC row, extracted and added, shows its type's research buttons (same set and order as its card) at the far right, always visible, aligned in one column across rows and groups.
- Clicking a row button opens the right page in a new tab (`noopener noreferrer`). It does not copy, open or close a card, or change the selection. The page makes 0 requests. Row clicks elsewhere behave as before (ADR-0019).
- Defanged mode shows defanged text with raw-value links.
- Labels meet AA and accents meet 3:1 in both themes on every row background (`contrast.mjs`). No horizontal scroll at 1280 px. The narrow layout stays usable.
- Render timings are recorded and within budget. Docs are updated. All tests and gates pass.
- Nick reviews the new row layout in both themes (Gate: review).

## Phase-specific docs
Spec amendment §4.15 (row launch buttons: placement, labels, gestures, `KEEP_OPEN`, keyboard rule; extends §2.2, E4 and D2), ADR-0026 addendum (builder, alignment method, keyboard choice, colour treatment and contrast numbers), README ("Using it", the screenshot if it shows the list), `docs/NXI_USER-GUIDE.md`, `docs/NXI_ARCHITECTURE.md`, `docs/NXI_THREAT_MODEL.md` T6 (row links), `docs/NXI_QA.md`, CHANGELOG `[Unreleased]` (Added). Screenshots `docs/qa/NXI_phase08c-*.jpg` (list with row buttons in dark and light, narrow layout, an added row). No version bump and no release here.

Then the standard close-out checklist.
