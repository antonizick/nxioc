# NXI Phase 05: Popover card UI

**Model:** Opus 5.5 (`/model claude-opus-5-5`) · **Depends on:** 03, 03a, 04 · **Branch:** `phase-05-popover-card` · **Gate:** review

## Read first
`CLAUDE.md`, `prompts/NXI_shared-instructions.md`, and the spec sections §2.2, §3, §4.1 (A2, A3, A5), §4.2 (R2, R6, R9, R11, R12, R13, R15, R16, R17), §4.3 (S1, S2, S5). ADR-0002, ADR-0005, ADR-0008, the Phase 03 long-list ADR and the Phase 04 indicators ADR. Phase Log entries for Phases 03 and 04 (data model, `NXI.lookup` API, any deviations).

## Goal
Left-clicking an IOC opens a polished, accessible popover card next to the cursor. It renders each section progressively from `NXI.lookup.run()` with skeletons, shows "unavailable from keyless source" for failed sections, a neutral VirusTotal reputation block, and always ends with prominent VirusTotal and IPinfo launch buttons. It never ends up empty or crashed.

## Tasks
1. **`src/card.js` → `NXI.card.open(ioc, anchor)`, `close()`**, DOM via `createElement`/`textContent` only (S1):
   - **Header:** the value in monospace in the current Raw/Defanged mode; type chip (IPv4, IPv6, Domain, MD5, SHA-1, SHA-256); "private/reserved" chip when applicable; copy button (copies the displayed form, "Copied" feedback); the **Indicators** strip (gray/amber/red bar plus a reasons line, labelled "Indicators", never "score"; R12) that starts gray ("No signals yet") and updates as data arrives.
   - **Sections by type.** IP: Location (flag + city/region/country, R11), Network (ASN, holder/org, CIDR or range, RIR, allocation type; show RDAP vs RIPEstat values side by side if they differ), Exposure (ports, CVE count, hostnames, tags, CPEs collapsed beyond 5). Domain: Domain (registrar, created and age, expires, status flags, NS, MX), "Resolves to" (A records, then the first public IP's Location, Network and Exposure). Hash: Hash (known file: filename, source, or "Not in CIRCL hashlookup", or unavailable; ADR-0002).
   - **Reputation block** (every type): neutral styling, text "Reputation checks live on VirusTotal", no number, colour or verdict (§2.2).
   - **Footer launch buttons:** VirusTotal (all types) and IPinfo (IPs only), from `NXI.links`, `<a target="_blank" rel="noopener noreferrer">`, styled as large buttons in each brand's colour. **Find the brand hex values** from each company's public site or brand page, cite the source URL in a CSS comment and THIRD_PARTY_NOTICES (trademark note), and check AA contrast of the label. Never guess them (R17).
   - **States:** a per-section skeleton (shimmer, static under reduced motion) while its sources are pending; "unavailable from keyless source" when all its sources failed; rows from `hidden` sources (ipinfo 401/429) are omitted silently; reserved IP → "Private/reserved address: no public data" note instead of sections; Live lookups OFF → "Live lookups are off" note plus the launch buttons (A5).
2. **Positioning and dismissal (R15):** offset about 12 px from the pointer; clamp to the viewport with an 8 px margin and flip left/up when needed; reposition when content grows (ResizeObserver) without jumping past the edge; close on outside `pointerdown`, Esc, and `scroll` of the window or either pane; one card at a time; opening another IOC prioritises its lookups (`NXI.lookup.prioritize`). Keyboard: Enter/Space on a focused row opens the card anchored to the row; focus moves to the card (`role="dialog"`, `aria-labelledby`), Tab stays sensible, and closing returns focus to the row.
3. **Wiring in `src/app.js`:** delegate `click` (left button only) and `keydown` on the IOC list to `NXI.card.open`. *(Phase 03 note)* Rows are `#iocs li.ioc` with `data-value`, `data-type`, optional `data-reserved`, and the IOC object as the expando `row.nxiIoc`; groups render 500 rows then a "Show N more" button (ADR-0011), so delegate on `#iocs`. Subscribe to mode changes with `NXI.display.onChange(fn)`; read the mode from `NXI.display.mode`. `#status` (`role="status"`) is the polite live region; `#iocs` is not live. Lookups start **only** here (S2), never during extraction. Toggling Raw/Defanged while a card is open updates its header value.
4. **Motion (R16):** 120–180 ms fade and scale on open, gentle fade on section fill; none under `prefers-reduced-motion: reduce`.
5. **`src/audio.js` → `NXI.audio`:** *(Phase 03a note: use the Nx-Bookmarks voices from spec §4.6 B5, hover 1500→2100 Hz sine 50 ms and click 700→380 Hz triangle 110 ms + 2600→1800 Hz sine 30 ms, still default off; style the card with `--panel`, `--border`, `--radius`, `--shadow`, and `--glass` plus blur if it should feel like the header)* short sine blip (about 40 ms, gain ≤ 0.05, slight pitch per IOC type) on row hover/focus, throttled (at most one per 60 ms), only when the Sounds toggle is on; create or resume the `AudioContext` lazily on the first user gesture; no sound under any error.
6. **Themes:** card, skeletons, chips, indicators strip and buttons look right in dark and light (check both); every text pair meets AA.

## Out of scope
New sources or changes to the lookup engine's semantics (raise a follow-up instead), README (06), formal cross-browser QA and threat model (07).

## Tests
- Unit (`tests/card.test.mjs`): the pure helpers you extract from `card.js`, `positionCard(pointer, size, viewport) → {x, y}` (edges, corners, flips, tiny viewports) and `sectionState(sources)` (loading/ok/unavailable/hidden), run in `vm` without a DOM.
- Manual in Chromium (Claude in Chrome tools; GIF `nxi_card_demo.gif` of opening an IP, a domain and a hash card): with `samples/NXI_mixed-sample.txt` pasted, open a card for each type. Watch DevTools Network to confirm requests start only on click, go one at a time, and the second open of the same IOC makes no requests. Confirm Esc, outside click and pane scroll close it, cards near each viewport edge stay on screen, keyboard open and close work, and reduced motion (DevTools rendering emulation) removes the animations.
- `node --test tests/` and `node scripts/check.mjs` pass.

## Acceptance criteria
- For 8.8.8.8 the card shows real Location, Network and Exposure data from the live sources and correct VT and IPinfo buttons. For example.com it shows registrar, dates and NS plus the resolved IP's data. For the empty-file SHA-256 it shows the CIRCL result or "unavailable from keyless source" (record which), and the VT button.
- Killing the network (DevTools offline) mid-load yields "unavailable" sections, never a blank or broken card, and the launch buttons still work.
- No console errors other than the expected CORS failures (ADR-0002), each of which degrades silently.
- Nick reviews the card (Gate: review): post the GIF path and screenshots in the close-out message.

## Phase-specific docs
`docs/NXI_ARCHITECTURE.md` (card states, positioning, dismissal, a11y, audio), THIRD_PARTY_NOTICES (brand colours and trademarks), CHANGELOG, ADRs for brand colour sources and any UX deviation. Then the standard close-out checklist.
