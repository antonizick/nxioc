# NXI Phase 08b: AbuseIPDB launch button

**Model:** Sonnet 5.5 (`/model claude-sonnet-5-5`) · **Depends on:** 08 · **Branch:** `phase-08b-abuseipdb-link` · **Worktree:** `../nxioc-phase-08b` · **Gate:** review

Every card ends with launch buttons that open an IOC's page on VirusTotal and, for IPs, IPinfo (spec §2.2). Nick wants **AbuseIPDB** next to them, so one click takes the analyst to that IOC's AbuseIPDB report (abuse confidence score and reports). It is a link-out only: AbuseIPDB's API needs a key, so the card never fetches from it and never shows its score (no invented verdicts). This phase was inserted after 08 (release 1.0.0). It can run in parallel with Phase 08a (auto-research), which works on the lookup engine and header; the two meet only in `CHANGELOG.md`, README and `docs/NXI_QA.md`.


> **Note from Phase 08a (auto-research, merged first):** Auto-research is on by default, so a fresh browser starts background lookups after a paste. `scripts/qa_browser.mjs` presets `nxi.auto=false` for every scenario except `auto`, so `links`, `static`, `matrix` and friends still measure click-only behaviour; in a manual browser check, untick **Auto-research** first, or a "0 requests" check will see background traffic. The header `.toggles` group now also holds `#toggle-auto` and `span#auto-progress` (after `#toggle-live`); `src/app.js` has an Auto-research block in its settings and `bindAutoResearch`; `src/styles.css` has `.toggle.check`, `.toggle[aria-disabled]` and `.auto-progress` after `.toggle.icon`. `NXI.lookup` gained `prefetch`/`cancelPrefetch`/`prefetchStatus`/`onPrefetch` (spec §4.13).
## Read first
`CLAUDE.md`, `prompts/NXI_shared-instructions.md`, the spec §2.2, §4.2 (R6, R13, R17), §4.3 (S3, **S5**), §4.8 D3, §4.12 H6. ADR-0008, **ADR-0016** (how brand colours are chosen: from the brand's own logo file, never guessed, AA labels), ADR-0022 (no VT for ranges; IPinfo range pages only where verified) and **ADR-0025** (this phase's decisions). Phase Log entries for 05, 07 and 07a. `docs/NXI_ARCHITECTURE.md` (links, card), `docs/NXI_THREAT_MODEL.md` T6, `docs/NXI_QA.md` §4 and §11.4, README "What is live and what is a link-out" and "Known limitations", `THIRD_PARTY_NOTICES.md`.

## Nick's request (verbatim intent, 2026-12-23 08:07 CST)
> also, Can we add the website?abuseipdb.com is a resource the same way we have virus total?  so that if the user wants to research IP addresses domain names, etc. The user can click the button and it will take them to the scoring page to the associated IOC

Intake answer (2026-12-23 08:13 CST): AbuseIPDB button for **IPs, domains and CIDRs** (each only once its page is verified in a browser).

Numbered items:
1. **AbuseIPDB button.** Cards end with an **AbuseIPDB** launch button like the VirusTotal one, opening the IOC's AbuseIPDB check page in a new tab.
2. **Types.** IPv4 and IPv6 (`/check/<ip>`), domains (`/check/<domain>`) and CIDRs (`/check-block/<network>/<len>`), each only for the forms a real browser shows as that IOC's report. Hashes: none (AbuseIPDB has no file lookup).

## Decisions already made
- [ADR-0025](../docs/NXI_DECISIONS.md#adr-0025-abuseipdb-launch-button) (intake, 2026-12-23 08:13 CST, Nick): an AbuseIPDB launch button for IPs, domains and CIDRs; link-out only (no fetch, no score shown); a URL pattern ships only after a browser check shows the IOC's own report, and anything unverified gets no button (the ADR-0022 IPinfo precedent).
- ADR-0016 governs the button colour; S5 and T6 govern the URL (fixed `https://www.abuseipdb.com/` template, the validated value URL-encoded per segment, `target="_blank" rel="noopener noreferrer"`).

## Goal
Nick opens the 8.8.8.8 card. The footer reads **VirusTotal · IPinfo · AbuseIPDB**, and AbuseIPDB opens `https://www.abuseipdb.com/check/8.8.8.8` in a new tab. The example.com card's AbuseIPDB button opens AbuseIPDB's report for `example.com`. A `/24` CIDR card's button opens the block report, if AbuseIPDB serves one for that length. A hash card shows no AbuseIPDB button. The page makes no request to AbuseIPDB, ever.

## What exists (verified 2026-12-23 08:13 CST; re-check before relying on it)
- `src/links.js`: pure `vt(ioc)` and `ipinfo(ioc)` builders plus `encodeSegment` (keeps `:` literal, encodes `/ ? #`). `ipinfo()` builds a CIDR range URL from `NXI.extract.cidrNetwork()` and appends a validated `/<len>`, only for lengths in `IPINFO_RANGE_LENGTHS` (the pattern to copy for verified CIDR lengths). Exported as `NXI.links = { vt, ipinfo, encodeSegment }`.
- `src/card.js`:
  - `buildModel` (`card.js:340`) builds `links = { vt, ipinfo }`. The reputation text is "Reputation checks live on VirusTotal", or `NO_REPUTATION_TEXT` (`card.js:29`) for a CIDR without a VT button.
  - The footer (`card.js:615-619`) renders only when a link exists, through `launch(href, cls, text)` (`card.js:386`).
- `src/styles.css`: `--vt-bg/--vt-fg`, `--ipinfo-bg/--ipinfo-fg` in both theme blocks (`styles.css:26-29`, `:54-57`); `.launch-vt`, `.launch-ipinfo` (`:314-315`); `.card-launch` is `flex-wrap`, so three buttons wrap if needed.
- `scripts/contrast.mjs:27` checks the brand pairs (`vt` at 4.5, `ipinfo` at 3 as large text). `scripts/check.mjs` has a link-attribute gate. `scripts/qa_browser.mjs links` opens each IOC's launch links and records the final URL and title (`qa_browser.mjs:236-242` lists only `vt`/`ipinfo`: extend it).
- Tests touching links: `tests/links.test.mjs`, `tests/card.test.mjs` (`m.links` asserted with `vt`/`ipinfo` keys, e.g. `:130`, `:180`, `:227`, `:240`, `:260-266`), `tests/cidr.test.mjs:236-298` (including `deepEqual(m.links, { vt: null, ipinfo: null })` at `:245`, which a third key breaks), `tests/hostile.test.mjs:140-152` (no `/ ? #` escapes a launch segment).
- **Probe (curl, 2026-12-23 08:12 CST):** every `www.abuseipdb.com/check/…` and `/check-block/…` URL answered **403 with a Cloudflare "Just a moment..." challenge** to curl. So **verification must happen in a real browser** (Chromium and Brave, headed via Claude in Chrome if the headless run is challenged; if neither works, ask Nick to click through and report). Patterns to verify: `/check/8.8.8.8`, `/check/2001:4860:4860::8888` (literal `:`), `/check/example.com` (or another public domain), `/check-block/8.8.8.0/24` and a sweep of other lengths (for example `/16`, `/20`, `/25`, `/28`, an IPv6 `/48`), since AbuseIPDB may serve block reports only for some prefix lengths.
- Docs that list launch links: README (intro line 3, live vs link-out table, Known limitations), `docs/NXI_USER-GUIDE.md`, `THIRD_PARTY_NOTICES.md` (services table, trademark paragraph), `docs/NXI_ARCHITECTURE.md`, `docs/NXI_THREAT_MODEL.md` T6, SECURITY (if it lists link-outs).

## Tasks
1. **Verify the pages first** (before writing code), in Chromium and Brave: for each pattern above, record the final URL, page title and whether it is that IOC's report (not a search page, error, login wall or home page) in a new `docs/NXI_QA.md` section. Decide which IP, domain and CIDR forms (and which CIDR lengths) are verified. A Cloudflare interstitial that passes on its own in a normal browser counts as working. One that needs a login does not.
2. **Link builder** (`src/links.js`, pure): `NXI.links.abuseipdb(ioc)` returns `https://www.abuseipdb.com/check/<encodeSegment(ip)>` for IPv4 and IPv6, `…/check/<encodeSegment(domain)>` for domains, and `…/check-block/<encodeSegment(network)>/<len>` for a CIDR. The CIDR form uses `NXI.extract.cidrNetwork` and a validated length, and only lengths in an `ABUSEIPDB_BLOCK_LENGTHS` set built from task 1 (the IPinfo pattern; IPv6 only if verified). For hashes, unknown types and anything unverified it returns `null`. Reserved IPs still get the button (R6: launch buttons stay; it is a navigation, not a request from the page).
3. **Card** (`src/card.js`): `links.abuseipdb` in `buildModel`. Footer order **VirusTotal, IPinfo, AbuseIPDB** (default), via `launch(href, 'launch-abuseipdb', 'AbuseIPDB')`. The footer still appears only when some link exists, so a CIDR with only an AbuseIPDB link now gets a footer. Reputation text (default): "Reputation checks live on VirusTotal and AbuseIPDB" when both buttons exist, "…on VirusTotal" when only VT does, "…on AbuseIPDB" when only AbuseIPDB does (a CIDR). Keep `NO_REPUTATION_TEXT` only when neither exists. Never show a score.
4. **Brand colour** (ADR-0016 method): read the fill(s) of AbuseIPDB's own logo or favicon file served from `abuseipdb.com` (in the browser if curl is challenged), and record the URL and time. Add `--abuseipdb-bg/--abuseipdb-fg` to both theme blocks and `.launch-abuseipdb`, and pick a label colour that meets AA (4.5:1, or 3:1 only if the label qualifies as large text as IPinfo's does). Add the pair to `scripts/contrast.mjs`. **If no logo colour can be read, do not guess:** use a neutral launch style from existing theme variables and say so in the ADR addendum.
5. **QA tooling and gates:** extend `scripts/qa_browser.mjs links` (and the card checks that list `a.launch`) to include AbuseIPDB. `check.mjs` link-attribute gate must pass for the new anchor. Update `tests/hostile.test.mjs` so hostile values cannot escape the AbuseIPDB template (no `/ ? #` in the segment, host stays `www.abuseipdb.com`; for a CIDR, exactly one literal `/` rebuilt from validated digits).
6. **Docs:** spec amendment §4.14 (extends §2.2 and H6: AbuseIPDB link-out per type and verified lengths; brand colour). README: the intro mentions AbuseIPDB; the live vs link-out table gets AbuseIPDB rows; Known limitations notes that AbuseIPDB shows a Cloudflare check on first visit, if seen, and lists the CIDR lengths without a page. THIRD_PARTY_NOTICES: a services row (link-out only) and AbuseIPDB in the trademark paragraph with the colour source. Also update the user guide, architecture, threat model T6 and SECURITY if it lists link-outs.

## Out of scope
Any request to AbuseIPDB from the page (its API needs a key: never). Showing an abuse confidence score or any AbuseIPDB data on the card. AbuseIPDB "report this IP" links. Other new link-outs (urlscan, OTX, Talos…): raise `/phase-add`. Auto-research (Phase 08a). Row-level buttons: Phase 08c puts the launch buttons on every IOC row and reuses `NXI.links.abuseipdb`, so keep it pure, exported and `null` for anything without a verified page.

## Tests
`node --test tests/` (report counts), `node scripts/check.mjs`, `node scripts/contrast.mjs`, `node scripts/update_tlds.mjs --check`. New or updated:
- `links.test.mjs`: AbuseIPDB URL per type (IPv4, IPv6 with literal `:`, domain, CIDR verified and unverified lengths, hash `null`);
- `card.test.mjs` and `cidr.test.mjs`: the `links` shape with the new key, footer order, reputation text in each combination;
- `hostile.test.mjs`: template escapes;
- `contrast.mjs`: the new pair.

CI green.

## Acceptance criteria
- IP, domain and verified-CIDR cards end with an **AbuseIPDB** button after VirusTotal and IPinfo. It opens the IOC's AbuseIPDB report in a new tab with `noopener noreferrer`. Chromium and Brave final URLs and titles are recorded in `docs/NXI_QA.md`.
- Hash cards and unverified CIDR lengths have no AbuseIPDB button. No card is left with an empty footer or an empty Reputation block.
- The page never requests `abuseipdb.com` (DevTools: 0 requests to it on load, paste and card open).
- The button colour comes from AbuseIPDB's own logo file (source recorded) or is a documented neutral style. The label meets the contrast check.
- Docs and notices are updated. All tests and gates pass.
- Nick reviews the footer in both themes (Gate: review).

## Phase-specific docs
Spec amendment §4.14, ADR-0025 addendum (verified patterns and lengths, colour source, footer order, reputation text), README, `docs/NXI_USER-GUIDE.md`, `docs/NXI_ARCHITECTURE.md`, `docs/NXI_THREAT_MODEL.md` T6, `docs/NXI_QA.md`, THIRD_PARTY_NOTICES, SECURITY (if affected), CHANGELOG `[Unreleased]` (Added). QA screenshots `docs/qa/NXI_phase08b-*.jpg` (an IP card footer in both themes, a CIDR card). No version bump and no release here.

Then the standard close-out checklist.
