# NXI Phase 07: Hardening, security review & browser QA

**Model:** Opus 5.5 (`/model claude-opus-5-5`) · **Depends on:** 05, 06, 06a, 06b · **Branch:** `phase-07-hardening-qa` · **Gate:** review

## Read first
`CLAUDE.md`, `prompts/NXI_shared-instructions.md`, and the whole spec (§3.1 deliverables especially, and all of §4). Every ADR. Phase Log entries for Phases 02–06b and their follow-ups.

## Goal
Prove the deliverables of spec §3.1 in real browsers and close every follow-up: with a mixed sample paste, DevTools Network shows the keyless endpoints returning and rendering, every launch link resolves to the right VT/IPinfo URL per IOC type, and the app is secure, fast, accessible and honest about its limits.

## Tasks
1. **Browser verification matrix (Chromium and Brave, from `file://`; ADR-0006).** Paste `samples/NXI_mixed-sample.txt`. For one IOC of each type (IPv4 public, IPv4 reserved, IPv6 public, domain, MD5, SHA-1, SHA-256):
   - open the card, then capture the DevTools Network requests (`read_network_requests` or a HAR summary; never commit a HAR). Record per request: URL, status, CORS outcome, time, and whether its data rendered. Confirm the requests are sequential, start only on click, and the reopen is cached (zero requests);
   - click each launch button and record the final URL loaded (VT GUI page for the IP, domain or file; IPinfo page for IPs). **Resolve ADR-0008** by opening the MD5 and SHA-1 VT links: if VT's GUI resolves them, mark it Accepted; otherwise supersede it (use the URL that works, for example VT's search URL) and fix `links.js` and its tests;
   - record Brave Shields effects (default shields) on each source, and update README "Known limitations".
   Put the full matrix in `docs/NXI_QA.md` (prefixed doc) with timestamps and browser versions (`chromium --version`, `brave --version`).
   *(Phase 04 note)* rdap.org's front end answers 403 to Node's default User-Agent (not to curl or a neutral UA); confirm browsers get the 302 and the registry's JSON. Expect InternetDB to return 429 if you hammer it while testing (it recovers after about an hour); record it rather than retrying in a loop. `node scripts/smoke_lookup.mjs 8.8.8.8 example.com <sha256>` gives a quick Node-side baseline for comparison. The sample's Tor exit (`171.25.193.25`) is the red-strip case.
2. **Threat model** `docs/NXI_THREAT_MODEL.md`: assets (pasted text, analyst opsec), trust boundaries (paste, API responses, redirects to registry RDAP servers, clipboard, including the Phase 06a row copies and block message, ADR-0019; third-party InternetDB hostnames and DNS A records entering the IOC list through the card's Add button, and from there the block message, ADR-0020), threats (HTML or script injection through pasted text or JSON fields, CSS injection, prototype pollution from JSON, link-target abuse, oversized or hostile responses, DNS tip-off, data leakage via Referer, `localStorage` contents), mitigations and their evidence (S1–S6, CSP, `check.mjs`). Add hostile-input tests: IOC-looking strings containing `<img onerror>`, RDAP vcard fields holding HTML or very long strings, InternetDB arrays of 10,000 ports. All must render as inert text, with long values truncated.
3. **Static review:** re-run `node scripts/check.mjs`; grep for `innerHTML`, `on*=`, `javascript:`, `target=` without `rel`; confirm the CSP is present and effective (try a temporary inline `<script>` in a scratch copy and see it blocked). Confirm no request happens on load or during paste (Network panel, a fresh profile).
4. **Performance (R7):** measure in Chromium the time from a 2 MB paste to the list rendered, and the longest task. *(Phase 03a note: headless runs only render when something animates; with the canvas on, the browser's own layout of 2 MB in the memo textarea costs one 380–770 ms task beyond the ~140 ms extraction. Decide on a mitigation, e.g. `wrap="off"` on the memo, and record it.)* Measure `extract()` in Node again. Record the numbers; fix if over budget.
5. **Accessibility:** keyboard-only pass (paste, buttons, toggles, open/close card, launch links), visible focus, `aria-pressed`/`aria-live`/dialog semantics, contrast in both themes (numbers), zoom to 200%, reduced-motion emulation. Fix what fails.
   *(Phase 06a note, planned 2026-12-15 16:52 CST)* Include the block-message features (ADR-0019, spec §4.9): row checkboxes (not tab stops; Space toggles selection on a focused row, Enter copies and opens the card), the `#preamble` pane (button, Enter/Space copies, state in its accessible name), the `#preamble-tip` tooltip on hover and focus, and selected-row contrast in both themes. Confirm that ticking, hovering and pane clicks make zero network requests.
   *(Phase 06b note, planned 2026-12-15 18:00 CST)* Include the card's Add button on Hostnames / A records rows (label and state in its accessible name; the `Added` state is `aria-disabled` and stays focusable, as built), added rows (provenance marker readable by screen readers, distinct colour not the only cue, AA alone and when selected, both themes), their ✕ (not a tab stop) and Delete on a focused added row, focus return after a removal, and the open card staying open with Esc returning focus after an Add. Confirm that Add and ✕ make zero network requests (ADR-0020, spec §4.10).
6. **Licence and dependency audit:** confirm there are no third-party code files, no CDN, no fonts; THIRD_PARTY_NOTICES is complete (IANA data, brand trademarks); the `LICENSE` header is right.
7. **Close follow-ups:** every follow-up in the Phase Log from 01–06b is fixed or explicitly deferred with a reason (and a CHANGELOG/README note if user-visible). Refresh `src/tlds.js` (`node scripts/update_tlds.mjs`) and record the snapshot version. **Phase 06 hand-offs:** the README says Brave Shields effects and MD5/SHA-1 VirusTotal links are "to be confirmed in Phase 07" (edit those two bullets under Known limitations with the observed results); THIRD_PARTY_NOTICES has no Shodan general terms page (none found in Phase 06), so look again and fix or keep the note; the VirusTotal terms URL is not linked (docs site redirects to unrelated Google Cloud terms).

## Out of scope
New features (use `/phase-add`), release tagging (08).

## Tests
Full `node --test tests/` (report counts), `node scripts/check.mjs`, plus the new hostile-input tests. CI green.

## Acceptance criteria
- `docs/NXI_QA.md` shows, for both browsers, each keyless endpoint returning and rendering (or failing exactly as documented, for example hashlookup CORS, ipinfo 429), and every launch link resolving correctly per IOC type.
- ADR-0002 (observed hash behaviour), ADR-0008 and ADR-0010 have a final status.
- Threat model written; hostile-input tests pass; zero open follow-ups without a disposition.
- Performance and accessibility numbers recorded and within the spec's targets.
- Nick reviews `docs/NXI_QA.md` (Gate: review).

## Phase-specific docs
`docs/NXI_QA.md`, `docs/NXI_THREAT_MODEL.md`, README (limitations, tested browsers), SECURITY, `docs/NXI_ARCHITECTURE.md`, THIRD_PARTY_NOTICES, CHANGELOG, ADR status updates. If you change anything on the host OS (for example installing a browser), log it in `/home/nick/Documents/04 Resources/OSMods/`. Then the standard close-out checklist.

## Phase 05 note (2026-12-15 14:23 CST)
- Phase 05 QA ran in Chromium through a local static server (`http://127.0.0.1:<port>`), because the browser extension refuses `file://` URLs. Re-check the card over `file://` by hand (or with headless Chromium), and in Brave.
- Reduced motion was verified only by the CSS rule (no emulation tool was available): confirm with DevTools rendering emulation.
- The card does not yet truncate very long values (hostile-input task): long strings wrap (`overflow-wrap: anywhere`) and the card scrolls inside `max-height`. Add truncation if the 10,000-port test makes the card unusable.
- The header link button (ADR-0018) is a new link-out: include it in the S5 link audit (only http(s), `noopener noreferrer`).
- The Phase 05 demo GIF is `docs/qa/NXI_phase05-card-demo.gif`. Brave asks where to save each download, so an extension GIF export waits in a Save As dialog: tell Nick to save it.
