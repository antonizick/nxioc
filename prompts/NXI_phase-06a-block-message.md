# NXI Phase 06a: IOC selection, block message & click-to-copy

**Model:** Opus 5.5 (`/model claude-opus-5-5`) · **Depends on:** 05, 06 · **Branch:** `phase-06a-block-message` · **Worktree:** `../nxioc-phase-06a` · **Gate:** review

An analyst's paste usually holds a mix of malicious and harmless IOCs. Nick wants to mark the bad ones in the list and get a ready-made "please block" message on the clipboard in one click, and also to copy any single IOC just by clicking it. Today the only clipboard actions are **Copy all** (the whole list) and the card's **Copy** button. This phase adds a preamble pane above the IOC list, a per-row selection checkbox, a live block message built from the preamble and the selected IOCs, a hover preview of that message, and copy-on-click for rows. It was inserted after Phase 06 so that Phase 07 hardens and QAs it before release.

## Read first
`CLAUDE.md`, `prompts/NXI_shared-instructions.md`, the spec §4.1 (A3, A5), §4.2 (R15, R16, R17), §4.3 (S1, S2, S4, S5), §4.6 (B1–B5), §4.8 (D1, D2). ADR-0003, ADR-0011, ADR-0017, ADR-0018 and **ADR-0019** (this phase's decisions). Phase Log entries for Phases 03, 05 and 06. `docs/NXI_USER-GUIDE.md` and the README "Usage" section (you will update both).

## Nick's request (verbatim intent, 2026-12-15 16:47 CST)
From `prompts/NXI_change-request-template 1.md` (Nick's filled copy, kept untracked in the main checkout):

> # Change request: Capturing IOC. to clipboard
>
> I need the ability to easily capture IOC's to the Clipboard. So there are several capabilities I would like to add if the languages we are already using support it.
> 1. In a short two-line window above the: Extracted IOCs pane (make it same width) There should be something we will call the 'default: preamble' This should be easily configurable by the user by editing the JavaScript in the same way the user has the ability to Add that optional button to the UI. For now I'd like you to make the value of that 'default: preamble' : "SOC please block: "
> 2. for each of the IOC's extracted in the right 'Extracted IOC's' pane There should be The ability to select or deselect each IOC (with a visual cue indicating when the IOC is selected) As the user interacts with the right 'Extracted IOCs' pane I want to maintain a Data-Variable that has at the top line the value of the 'default: preamble' We asserted above, , Then on the next line..would be a curated list of IOC's that were selected by the user. When the user's mouse hovers over the "default: preamble' " pane The current value of that data-variable should appear in a poup window near the cursor. On Mouse-Out The pop-up window should disappear. If the user Left-Clicks the "default: preamble' " pane, The contents of the.. data-variable should be placed on the clipboard.
> 3. When the user clicks on any.. IOC on the 'Extracted IOCs" pane The value of that IOC should be placed on the clipboard
>
> Ultimately what's happening here is there will be a mix of evil and non-evil IOCs in the right Extracted IOCs pane. I want to give the user the ability to identify the evil IOCs And then by left clicking the default: preamble' pane have a crafted message on the clipboard that consists of the default message and the identified IOCs.
>
> - After phase: 06 · Urgency: before release · Can it run alongside another phase? ye

Numbered items:
1. **Preamble pane.** A short two-line pane directly above "Extracted IOCs", the same width, showing the preamble. Set by a constant at the top of `src/app.js`, like the custom link. Default `SOC please block: `.
2. **Selection and block message.** Each IOC row can be selected or deselected, with a visual cue. A live message holds the preamble on line 1 and the selected IOCs below it. Hovering the preamble pane shows that message in a popup near the cursor, which disappears on mouse-out. Left-clicking the pane copies the message.
3. **Click to copy.** Clicking an IOC row copies its value.

Nick asked whether the stack supports this: it does. The Clipboard API with the existing `execCommand` fallback already works over `file://` (Phase 03 verified both paths), and the rest is plain DOM work.

## Decisions already made
- [ADR-0019](../docs/NXI_DECISIONS.md#adr-0019-block-message-row-selection-and-click-to-copy) (intake, 2026-12-15): (1) left-click on a row **copies the value and opens the card** as today, and a **checkbox at the start of each row** selects it; (2) the message has **one IOC per line** under the preamble line; (3) copied values (single and message) **follow the Raw/Defanged toggle**, like Copy all; (4) the preamble is a **JS constant only** (`PREAMBLE` at the top of `src/app.js`, next to the custom-link settings, ADR-0018 pattern), with no in-page editing and nothing stored.
- ADR-0017 (card dismissal) and ADR-0018 (header link pattern) still hold; extend them as noted below.

## Goal
With the sample pasted, Nick ticks two IOCs, hovers the preamble pane and sees `SOC please block:` with those two IOCs listed under it, clicks the pane and pastes exactly that message elsewhere. Clicking any row puts its value on the clipboard and still opens its card. Nothing new is sent over the network, and nothing is persisted.

## What exists (verified 2026-12-15 16:50 CST; re-check before relying on it)
- `index.html`: `<main class="layout">` holds `section.memo-pane`, `section.ioc-pane` (`h2#iocs-heading` "Extracted IOCs", `p#status` role=status, `div#iocs`) and `div.actions` (Raw / Defanged / Copy all). The CSP needs no change for this work.
- `src/styles.css`: `.layout` is a 3-column grid `minmax(0,1fr) minmax(0,1fr) auto`; `.pane` has `min-height: 60vh`; `.ioc-pane { max-height: calc(100vh - 6rem) }`; under 900 px the grid becomes one column (`.ioc-pane { max-height: 75vh }`). Rows: `.ioc`, `.ioc:hover/.ioc:focus-visible` use `--accent-soft`; `.chip`, `.marker`. No selected-row style yet.
- `src/app.js`:
  - top-of-file settings block `CUSTOM_LINK_LABEL` / `CUSTOM_LINK_URL` (ADR-0018), the place for `PREAMBLE`;
  - `makeRow(ioc, mode)` builds `li.ioc` (tabIndex 0, `data-value`, `data-type`, optional `data-reserved`, children `span.ioc-value` **first** (`refreshMode` relies on `row.firstChild`), `span.chip`, `span.marker`), with the expando `li.nxiIoc`;
  - `IocList` (`render`, `appendRows` with 500-row paging and "Show N more", `refreshMode`), the instance is `NXI.iocList`;
  - `copyText(text, env)` (Clipboard API, then `fallbackCopy` with `execCommand`), exported as `NXI.app.copyText`;
  - `bindCopy` (Copy all → `NXI.extract.format(result, mode)`, status "Copied N IOCs (mode)");
  - `makeStatus` → `say(message, sticky)` on `#status`;
  - `bindCard(container)`: delegated `click` (button 0) → `NXI.card.consumeToggle(row)` then `NXI.card.open(row.nxiIoc, {x,y}, row)`; `keydown` Enter/Space on a focused row → open anchored by `rowAnchor`; hover/focus blips via `NXI.audio.hover(type)`;
  - `NXI.display` (`mode`, `onChange`), `NXI.app = { copyText, fallbackCopy, customLink, PAGE }`.
- `src/card.js`: `KEEP_OPEN = '.actions, .toggles'` (pointerdown there does not dismiss the card, ADR-0017 #1); `open(ioc, anchor, row)` moves focus into the card; `consumeToggle(row)`; the card's own **Copy** button uses `NXI.app.copyText`; pure `positionCard(pointer, size, viewport)` clamps a box inside an 8 px margin with flips. Reuse it for the hover popup.
- `src/extract.js`: `format(result, mode)` joins the list one per line; `defang(ioc)`; IOC values are deduplicated case-insensitively.
- `scripts/check.mjs`: forbidden-API gate (no `innerHTML` etc.), `fetch(` only in `lookup.js`, script load order, CSP, link attributes. `scripts/contrast.mjs` checks theme pairs.
- Tests: `tests/shell.test.mjs`, `tests/card.test.mjs` (includes `customLink`), `tests/helpers.mjs` (`loadNXI(files, globals)`), 68 tests total.
- Docs that describe today's click behaviour: README "Usage" (line "Click an IOC … to open its card"), `docs/NXI_USER-GUIDE.md` §panes and §card ("Left-click an IOC row…"), spec R15 and §4.8 D2, ADR-0017.

## Tasks
1. **Setting.** Add `const PREAMBLE = 'SOC please block: ';` to the top-of-file settings block in `src/app.js`, with a comment in the same style as the custom-link lines: what it is, that the message is this line followed by one selected IOC per line, and an example. The message's first line is `PREAMBLE.trimEnd()` (the trailing space is dropped from line 1; record this in the ADR addendum). An empty or whitespace-only preamble means the message is just the IOC lines, and the pane shows a muted "(no preamble set)" placeholder.
2. **Pure message builder** in `src/app.js`, exported on `NXI.app` and loadable in `node:vm` without a DOM: `blockMessage(preamble, iocs, mode) → string`, which gives the preamble line, then each IOC on its own line in the given order and in the given mode (`NXI.extract.defang` for `defanged`), `\n` line endings, and no trailing newline. With zero IOCs it returns the preamble line alone. Keep it free of `document`/`window`.
3. **Selection state** (`NXI.selection` or a field on `IocList`; your choice, documented): a `Set` keyed by IOC value. Rules:
   - The message lists the selected IOCs in **list order** (IPs, domains, hashes, as rendered), not click order. Default; change it only with a reason in the ADR addendum.
   - Re-extraction (memo edits) **keeps** selections whose value is still in the new result and drops the rest; rows rendered later by "Show N more" come up ticked if they are selected.
   - The selection is **in memory only**: never `localStorage`, never sent anywhere (S2, S4). A reload clears it.
   - Expose a read-only view for tests and the popup, for example `NXI.selection.message()` and `.count()`. This is the "data-variable" of the request: one source of truth, recomputed from the current result, selection, preamble and mode rather than kept as a separate string that can go stale.
4. **Row checkbox and visual cue.** In `makeRow`, add a checkbox control at the **start** of the row, keeping `span.ioc-value` reachable for `refreshMode` (update `refreshMode` to target `.ioc-value` instead of `firstChild`). Default: a native `<input type="checkbox">` with an `aria-label` such as "Select 198.51.100.7 for the block message" and `tabIndex = -1`, so 500 rows do not add 500 tab stops. Keyboard selection is covered in task 6. Selected rows get a clear cue that does not rely on colour alone: the tick itself plus an accent border or fill through a new CSS variable (for example `--selected` / `--selected-border`) in both themes, AA-checked in `scripts/contrast.mjs`. The cue means "selected", never "malicious": no red and no verdict wording (never invent a verdict). A click on the checkbox toggles selection only. It must **not** copy, open the card or play the click voice, and it does not dismiss an open card (add the checkbox selector to `KEEP_OPEN` in `card.js`, ADR-0017 #1).
5. **Preamble pane** in `index.html`, above `section.ioc-pane` and in the same grid column, so it has the same width at every breakpoint. Wrap the two in a column container, or use grid rows, and keep the 900 px single-column layout working. Default markup: a `<button type="button" id="preamble" class="preamble-pane">` (keyboard-reachable, so no extra role is needed) with two lines:
   - line 1: the preamble text (monospace, truncated with an ellipsis if long);
   - line 2 (muted): `No IOCs selected: tick IOCs to add them` / `1 IOC selected · click to copy` / `N IOCs selected · click to copy`.
   Its accessible name carries the state, for example "Copy block message: SOC please block:, 3 IOCs". It is short: two lines, not a pane with `min-height: 60vh`. Shrink `.ioc-pane`'s `max-height` by the pane's height so that the page still does not scroll at common sizes. Build all text with `textContent` (S1).
6. **Clicks and keys.**
   - **Preamble pane click / Enter / Space:** with at least one IOC selected, `copyText(message)` and say "Copied block message (N IOCs, mode)" in `#status`. With none selected, copy nothing and say "No IOCs selected: tick the ones to block first." Default; if you think copying the bare preamble is more useful, record why. A pointerdown on the pane does not dismiss an open card (add to `KEEP_OPEN`).
   - **Row left-click (ADR-0019 #1):** copy the row's value in the current mode **and** open the card, as today. Copy first, synchronously inside the click handler, so the user gesture is still valid for the Clipboard API. Then say "Copied <value>". The click that closes the open card's own row (`consumeToggle`) also copies; that is harmless and consistent. Clicks on the checkbox, "Show N more" or anything outside `li.ioc` copy nothing.
   - **Keyboard on a focused row:** **Enter** copies and opens the card (matching the click). **Space** toggles the row's selection (the listbox convention, so keyboard users can select without a tab stop per checkbox) and no longer opens the card. This changes R15's "Enter/Space opens", so record it in the ADR addendum and the spec amendment, and update `rowAnchor`'s caller. If you find a strong reason to keep Space for the card, use another key (for example `x`) and record it.
   - Sounds: keep the existing hover blip; a selection toggle may reuse the click voice only when Sounds is on (B5). No sound by default.
7. **Hover preview popup.** A single `div#preamble-tip` (`role="tooltip"`, linked by `aria-describedby` from the pane) appended once, hidden by default. On `pointerenter`/`pointermove` over the pane it shows the **current** message (rebuilt each time it is shown, so it tracks selections and Raw/Defanged), positioned near the cursor with `NXI.card.positionCard` (about 12 px offset, clamped in the 8 px margin). On `pointerleave` it hides. It also shows on keyboard `focus` of the pane, anchored to the pane, and hides on `blur` and Esc. Text via `textContent` with `white-space: pre-wrap`, monospace, `pointer-events: none`. For long selections, show the first 20 IOC lines plus "… and N more" in the popup only; the clipboard always gets the full message. Default; a different cap is fine with a note. With nothing selected it shows the preamble line plus a muted "(no IOCs selected)". It must not trap focus or steal clicks, and must not appear while the card is being dragged or positioned. Reduced motion: no fade.
8. **Wire-up and state changes.** Update the pane text, the accessible name and an open popup whenever the selection changes, the list re-renders, or `NXI.display.onChange` fires. Copy all is unchanged and still copies the whole list (say so in the user guide, since it now sits next to a "selected only" copy).
9. **Quality gates.** `scripts/check.mjs` must pass unchanged. Add a gate only if you introduce a new pattern worth policing. `scripts/contrast.mjs` covers the new selected-row and preamble/popup colour pairs in both themes.

## Out of scope
Editing the preamble in the page or saving it (ADR-0019 #4: JS constant only; record any request for it as a follow-up), multiple preambles or templates, "select all / clear" buttons (allowed only as a single small "Clear" affordance on line 2 if it comes out naturally; otherwise a follow-up), sending the message anywhere (email, ticket, webhook), any verdict, colour-coding or auto-selection by indicator level, changes to the lookup engine or card sections, cross-browser QA and the threat model (Phase 07).

## Tests
- Unit, new `tests/app.test.mjs` (or extend `shell.test.mjs`), run in `vm` without a DOM where possible:
  - `blockMessage`: default preamble with 0, 1 and 3 IOCs; mixed types in list order; raw vs defanged (`198.51.100[.]7`, IPv6 `[:]`, hashes unchanged); empty and whitespace-only preamble; trailing space dropped from line 1; no trailing newline; IOC values containing `<img onerror=…>`-like text come back verbatim (the builder is text-only).
  - Selection rules: re-extraction keeps surviving selections and drops vanished ones; list order regardless of tick order; count; nothing written to a stubbed `localStorage`.
  - Popup truncation helper (if separate): 20 lines plus "… and N more".
- Existing tests stay green: the `refreshMode` change, the card open path and `customLink`.
- Manual in Chromium (Claude in Chrome from a local static server, since the extension refuses `file://`, as in Phase 05) **and** a `file://` check in headless Chromium or Brave over CDP for the clipboard read-back. With `samples/NXI_mixed-sample.txt`:
  - tick 198.51.100.7, `evil.example.net` and one hash; hover the pane (screenshot of the popup); click it; `navigator.clipboard.readText()` gives exactly `SOC please block:\n198.51.100.7\nevil.example.net\n<hash>`; switch to Defanged and repeat (`198.51.100[.]7`, `evil.example[.]net`);
  - click 8.8.8.8: the clipboard holds `8.8.8.8` and the card opens; the checkbox click neither copies nor opens a card;
  - keyboard only: Tab to a row, Space ticks it, Enter copies and opens, Esc closes; Tab to the preamble pane, the popup shows on focus, Enter copies;
  - edit the memo to remove one ticked IOC: it leaves the message; paging (1,200 IPs) keeps ticks on later pages;
  - DevTools Network shows **zero** requests for ticking, hovering and pane clicks (only row clicks with Live lookups on make lookups, as before);
  - both themes, the 900 px layout, and reduced motion.
- `node --test tests/*.test.mjs`, `node scripts/check.mjs`, `node scripts/contrast.mjs` pass.

## Acceptance criteria
- The preamble pane sits directly above "Extracted IOCs" at the same width (wide and narrow layouts), shows two lines, and reads `SOC please block:` by default. Changing `PREAMBLE` in `src/app.js` and reloading changes it.
- Each row has a checkbox; selected rows are visibly marked in both themes (AA) without relying on colour alone.
- Hovering the pane shows the current message near the cursor and mouse-out hides it; keyboard focus shows it too.
- Clicking the pane copies the preamble line plus the selected IOCs, one per line, in list order and in the current Raw/Defanged mode; with nothing selected, it says so and copies nothing.
- Clicking an IOC copies its value (current mode) and opens its card. Enter does the same; Space toggles selection.
- No new network request, nothing persisted, no `innerHTML`; `check.mjs` and `contrast.mjs` pass; no console errors.
- Nick reviews the interaction (Gate: review): put screenshots of the popup and a selected list in `docs/qa/NXI_phase06a-*.jpg`, plus a short GIF if the extension can save one, and give the paths in the close-out message.

## Phase-specific docs
- **Spec:** amendment §4.9 (v5) "Block message and click-to-copy" (E1 preamble setting, E2 selection, E3 message format and mode, E4 row click/Enter copies, Space selects (amends R15), E5 hover popup), referencing ADR-0019.
- **ADR-0019 addendum** (append a timestamped "Phase 06a implementation" paragraph; do not rewrite the intake text) for the defaults you kept or changed: list order, trailing-space rule, empty-selection click, Space key, popup cap, KEEP_OPEN additions. A separate ADR only if you reverse an intake decision, and only after asking Nick.
- `docs/NXI_ARCHITECTURE.md` (selection state, message builder, popup, KEEP_OPEN); README "Usage" (row click now copies too; checkbox; preamble pane; how to change `PREAMBLE`, next to the custom-link setting); `docs/NXI_USER-GUIDE.md` (panes, keyboard table, Copy all vs block message); CHANGELOG `[Unreleased]` Added/Changed; replace the README screenshot only if the old one is now misleading (it shows a card, so it probably is not).
- **Later prompts:** Phase 07's accessibility and keyboard pass and its threat model must cover the checkbox, the pane, the popup and the clipboard boundary. A note is already in its prompt, so adjust it if your design differs.

Then the standard close-out checklist.
