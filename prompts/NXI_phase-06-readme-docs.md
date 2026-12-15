# NXI Phase 06: README, usage & limitations

**Model:** Sonnet 5.5 (`/model claude-sonnet-5-5`) · **Depends on:** 04 · **Branch:** `phase-06-readme-docs` · **Gate:** auto

## Read first
`CLAUDE.md`, `prompts/NXI_shared-instructions.md`, and the spec sections §2, §3.1, §4 (all of it). ADR-0002, ADR-0005, ADR-0006, ADR-0007, ADR-0008 and the Phase 04 ADRs. Phase Log entries for Phases 03 (if complete) and 04, and `tests/fixtures/README.md`. **Parallel note:** Phase 05 may be running at the same time. Touch only `README.md`, `THIRD_PARTY_NOTICES.md`, `SECURITY.md`, `docs/NXI_USER-GUIDE.md` and `CHANGELOG.md`; do not edit `src/` or `index.html`.

## Goal
A README that lets an analyst use the tool in a minute and know exactly what is **live**, what is a **link-out**, and where the limits are, with no claim that the code or a verification does not support.

## Tasks
1. **`README.md`:** what it is (one paragraph plus the sketch image); quick start (download, double-click `index.html`; or serve with any static server); usage (paste, Raw/Defanged/Copy all, click an IOC, toggles); a **"Live vs link-out" table** with one row per source and per IOC type: endpoint, what it shows, auth (none), CORS status as verified in Phase 04 (cite the Phase Log), and failure behaviour. VirusTotal and IPinfo appear as link-outs (and IPinfo also as a live row that hides on 401/429).
2. **Known limitations** section, each item true at the time of writing: keyless ipinfo calls are usually rate-limited (401/429 → the row is hidden); CIRCL hashlookup is CORS-blocked for browser pages (ADR-0002), so hash cards usually show "unavailable", and DevTools logs a CORS error that you can ignore; no reputation verdicts (VT needs a key; the card links out instead); city-level location only via ipinfo; RDAP data quality varies by registry; Brave Shields may block some sources (fill in from Phase 07, otherwise "to be confirmed in Phase 07"); MD5/SHA-1 VT links pending verification (ADR-0008); tested in Chromium and Brave only.
   *(Phase 04 note)* Also true and worth listing (fixtures and `tests/fixtures/README.md`): Shodan InternetDB rate-limits bursts (HTTP 429 after about 40 quick lookups from one address, `retry-after` about an hour) and Exposure then shows "unavailable"; `.de` and some other ccTLDs have no RDAP service (rdap.org 404), so the Domain section shows DNS data only; rdap.org occasionally takes over 8 s to reach a registry and the RDAP rows are then skipped; the `pqc` tag is listed but ignored by the indicators (ADR-0014). CIRCL hashlookup data is CC BY (acknowledge https://www.circl.lu/services/hashlookup/). THIRD_PARTY_NOTICES links were checked in Phase 04 except Shodan's general terms page (`https://www.shodan.io/legal` is 404): find and verify it.
3. **Privacy and opsec** section (ADR-0005): which third parties receive what (only the clicked value), the DNS tip-off risk for domains, the Live lookups toggle, nothing stored except three preferences, no telemetry, no keys.
4. **`docs/NXI_USER-GUIDE.md`:** a slightly longer walkthrough with the card anatomy (header, indicators, sections, reputation block, launch buttons) and what each state means (skeleton, unavailable, hidden, reserved, live-off); how the indicators strip is computed (R12 and the Phase 04 ADR), stated as "indicators, not a verdict".
5. **THIRD_PARTY_NOTICES:** verify and link each service's public terms or usage page (open them; do not quote or paraphrase beyond one line), note that no third-party code is bundled, and that the IANA TLD list is included as data.
6. **SECURITY.md:** finalise the reporting route and the threat summary (untrusted paste and API responses, `textContent` only, CSP, no keys).

## Out of scope
Code changes (report needed fixes as follow-ups), the final QA numbers (07 adds them).

## Tests
`node scripts/check.mjs` still passes. Every link in README, the user guide and THIRD_PARTY_NOTICES resolves (check with `curl -sI` and list the results in the Phase Log); every relative path exists.

## Acceptance criteria
- The README states, per source and type, what is live and what is a link-out, and lists the ipinfo rate-limit limitation explicitly (spec §3.1).
- No statement in the README contradicts an ADR or the Phase 04 fixtures.

## Phase-specific docs
README, `docs/NXI_USER-GUIDE.md`, THIRD_PARTY_NOTICES, SECURITY, CHANGELOG. Then the standard close-out checklist.

## Phase 05 note (2026-12-15 14:23 CST)
The card is built (see `docs/NXI_ARCHITECTURE.md` "Popover card", screenshots in `docs/qa/`). Document in the README and user guide: (1) the **header link button** (ADR-0018): set `CUSTOM_LINK_LABEL` and `CUSTOM_LINK_URL` at the top of `src/app.js`; it is hidden while the label has fewer than 2 characters or the URL is not absolute http(s); (2) card dismissal per ADR-0017 (display buttons and header toggles keep it open; clicking the same row closes it); (3) Phase 05 browser observations for Known limitations: CIRCL hashlookup was CORS-blocked in Chromium (hash cards show "unavailable from keyless source"), and rdap.org timed out at 8 s several times during QA (Network then fills from RIPEstat/ipinfo).
