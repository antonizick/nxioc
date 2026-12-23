# NXI: NXIOC Extractor Specification

> **Amendments override earlier sections.** §1–§3 are the owner's source brief, reformatted only. §4 is the Phase 00 refinement and wins wherever the two disagree.

**Source:** Nick's `/phased-project` request of 2026-12-15 06:24 CST (text plus the layout sketch `docs/NXI_source-sketch.png`). No earlier `ioc-extractor` code existed anywhere on the machine or in claude.ai artifacts (checked in Phase 00), so this is a greenfield build: the sketch defines the base app and the text defines how it is enriched.

## 1. Base app (from the sketch)

![Source sketch](NXI_source-sketch.png)

Three areas, left to right:

1. **User Memo Field.** The user can paste massive amounts of text into this block.
2. **Extracted IOC pane.** Using JavaScript, when the user puts text in the memo block, this pane updates itself and fills only with the IOCs extracted from that text (IP addresses, domain names and hashes).
3. **Three orange buttons.** They let the user show the IOCs either as raw text or "defanged", with brackets around the last dot, so that a domain name or an IP address looks like `[.]`.

## 2. Revision brief (verbatim intent)

Revise /ioc-extractor to run with ZERO API keys. Vanilla HTML/CSS/JS only, no frameworks/build/deps.

### 2.1 Primary mode (live, keyless)
On IOC left-click, the popover fires plain HTTPS `fetch()` calls to CORS-enabled, auth-free endpoints and renders whatever comes back. Fire them sequentially with a small delay, cache per IOC for the session, and only fetch on click (never during extraction). Any source that fails, 403s or times out is skipped silently; never block the card on it.

**IP addresses**
| Endpoint | Gives |
|---|---|
| `https://rdap.org/ip/{ip}` | network name, CIDR block (start-end), org handle/name, ASN, country [subnet + owner] |
| `https://stat.ripe.net/data/prefix-overview/data.json?resource={ip}` | ASN, prefix, holder, RIR [cross-check] |
| `https://stat.ripe.net/data/rir/data.json?resource={ip}&lod=1` | allocation type, country |
| `https://internetdb.shodan.io/{ip}` | open ports, hostnames, CPEs, tags (tor/vpn/proxy/cloud/residential/hosting), known CVE count |
| `https://ipinfo.io/{ip}/json` | try it; if it returns 401/429, just hide that row |

**Domains**
| Endpoint | Gives |
|---|---|
| `https://dns.google/resolve?name={domain}&type=A` (and MX, NS) | A records; then resolve the first IP through the IP pipeline above |
| `https://rdap.org/domain/{domain}` | registrar, creation/expiry dates, status flags, nameservers |

**Hashes**
| Endpoint | Gives |
|---|---|
| `https://hashlookup.circl.lu/lookup/sha256/{hash}` (also `/md5/`, `/sha1/`) | known filename/source, or "not found" |

### 2.2 Fallback mode (always present, not a substitute)
Every popover ends with two crafted launch links that open in a new tab, `target="_blank" rel="noopener noreferrer"`:
- **VirusTotal**: `https://www.virustotal.com/gui/ip-address/{ip}` | `/gui/domain/{domain}` | `/gui/file/{sha256}`
- **IPinfo**: `https://ipinfo.io/{ip}` (IPs only)

Style them as prominent action buttons in the VT and IPinfo brand colours. Keyless VT verdicts are impossible, so the reputation block shows a neutral "Reputation checks live on VirusTotal" state plus the launch button, **not** a fake or guessed verdict. Never invent scores.

## 3. Card content
- **Header:** IOC value (monospace, defang-aware), type chip, copy button, and a colour-coded risk strip derived only from real signals (e.g. InternetDB tor/vpn/proxy tags plus open-port count → gray/amber/red; no signal = neutral gray). Label it clearly as "indicators", not "VirusTotal score".
- **Sections:** Location (city/region/country plus flag, from RDAP/RIPEstat), Network (ASN, org owner, CIDR block, allocation type), Exposure (ports/CVEs/hostnames/tags), Domain (registrar, age, NS), Hash (known-file status).
- Per-section skeleton while loading; inline "unavailable from keyless source" text on failure. Never an empty card or a crashed card.
- **Keep:** dark/light themes, Web Audio hover blips (default off), subtle motion, reduced-motion support, click-off/Esc/scroll dismiss, on-screen edge clamping, offset from the cursor.

### 3.1 Deliverables
Working files, tested in a browser with a mixed sample paste. Verify in DevTools Network that the keyless endpoints actually return and render, and that every launch link resolves to the correct VT/IPinfo URL for each IOC type. The README notes what is live and what is a link-out, and lists the known limitation that keyless IPinfo calls are usually rate-limited.

---

## 4. Amendments (v1, 2026-12-15 06:38 CST)

These amendments supersede conflicting text in the earlier sections. Each amendment that records a decision has an entry in `docs/NXI_DECISIONS.md`.

### 4.1 Decisions confirmed by the project owner
| ID | Topic | Decision |
|---|---|---|
| A1 | Project prefix | `NXI` (repo folder `nxioc`). ADR-0001. |
| A2 | Hash lookups vs CORS | Phase 00 probe (curl, 2026-12-15 06:30 CST): `hashlookup.circl.lu` returns `Access-Control-Allow-Origin: https://hashlookup.circl.lu` for every origin (`null`, `http://localhost:8000`, `https://example.github.io`), including the OPTIONS preflight, so browser fetches from this app will almost certainly be CORS-blocked. **Decision: try it anyway, then degrade.** The fetch stays; if it fails, the Hash section shows "unavailable from keyless source" and the VT button. No proxy. Phase 07 records what the browser actually did. ADR-0002. |
| A3 | The three orange buttons | **Raw / Defanged / Copy all.** Raw and Defanged are a two-state display toggle (exactly one active); Copy all copies the whole list in the current display mode. ADR-0003. |
| A4 | Repo and licence | Private GitHub repo, MIT licence. Making it public needs Nick's explicit confirmation in-session. ADR-0004. |
| A5 | Opsec and privacy of live lookups | A one-line notice names the third parties a click contacts, and a header **"Live lookups"** toggle (default **ON**, remembered in `localStorage`). When it is OFF, a card shows the value, the type chip, the neutral indicators strip and the launch buttons only, and makes no network request. ADR-0005. |
| A6 | Browser QA scope | Chromium and Brave (both installed). Record Brave Shields effects on any source. Edge and Firefox are out of scope. ADR-0006. |
| A7 | Delivery | Open `index.html` by double-clicking it (`file://`), with classic `<script>` files and no ES modules (Chromium blocks module scripts over `file://`). It must also work unchanged from any static server. ADR-0007. |

### 4.2 Technical refinements
- **R1 CORS probe of the other endpoints (Phase 00, curl, not yet a browser).** rdap.org (`/ip/`, `/domain/`) sends ACAO `*` on its 302 and on the registry it redirects to (seen: `rdap.arin.net`, `rdap.verisign.com`). stat.ripe.net (both), internetdb.shodan.io, ipinfo.io/json and dns.google all send ACAO `*`, including for `Origin: null` (the `file://` case). InternetDB returned HTTP 200 for a private address (`10.0.0.1`). Phase 04 re-checks with captured fixtures and Phase 07 confirms in the browser.
- **R2 Defang rule.** Per the sketch, only the **last** dot is bracketed: `evil.example[.]com`, `198.51.100[.]7`. For IPv6, the last colon becomes `[:]`. Hashes are never changed. The defanged form is a display and copy form only; lookups and link-outs always use the raw value.
- **R3 Input refanging.** Pasted text is often already defanged. Before matching, extraction normalises `[.]`, `(.)`, `{.}`, `[dot]`, `(dot)`, `hxxp`/`hxxps`, `[:]` and `[at]`/`[@]`. It works on a copy; the memo text the user typed is never rewritten.
- **R4 IOC types.** IPv4; IPv6 (strict grammar, including `::` compression; no zone IDs); domains (valid labels plus a TLD from an embedded IANA root-zone snapshot, so `file.exe` and `readme.md` do not match, generated by a script and committed as data); hashes MD5 (32 hex), SHA-1 (40), SHA-256 (64). A hex run of any other length, or one embedded in a longer hex run, is not a hash. Hosts are taken from URLs and from email addresses (the domain part). No separate URL type in v1.
- **R5 Ordering, de-duplication and grouping.** Case-insensitive de-duplication (domains and hashes in lower case). Grouped as IPs, Domains, Hashes with counts; first-appearance order within a group.
- **R6 Private and reserved addresses.** RFC 1918, loopback, link-local, CGNAT (100.64/10), documentation, multicast, unspecified, IPv6 ULA/link-local/loopback are extracted and shown with a "private/reserved" marker, but **no live lookups are made** for them (the data is meaningless and the address may be internal). The launch buttons are still shown.
- **R7 Extraction performance.** Extraction is debounced (about 150 ms) and must handle a 2 MB paste in under 250 ms on the reference machine (measured in Phase 07). Rendering a long list must not freeze the page (render in chunks or cap the visible rows with a count, Phase 03's choice, recorded as an ADR).
- **R8 Lookup engine.** A single global FIFO queue; one request in flight; about 250 ms between requests; 8 s timeout per request (`AbortController`). `fetch` options: `credentials: 'omit'`, `referrerPolicy: 'no-referrer'`, `mode: 'cors'`, `cache: 'default'`. Results are cached per IOC value in an in-memory `Map` for the page session (never persisted). Reopening a card renders from the cache at once. A click on a different IOC while one is loading moves the new IOC's requests to the front; results for a closed card still fill the cache.
- **R9 Failure semantics.** Network error, CORS block, non-2xx, timeout or unparseable JSON all count as "source unavailable": nothing is thrown to the UI, the source's rows are hidden, and a section with no available source shows "unavailable from keyless source". The ipinfo row is hidden entirely on 401/403/429 (the brief). InternetDB 404 (`{"detail":"No information available"}`) is a valid "no exposure data" result, not a failure.
- **R10 Domain pipeline.** `dns.google` A, then MX, then NS, then `rdap.org/domain`; the first A record (if any, and if public) then goes through the IP pipeline, its results shown under a "Resolves to" subheading inside the same card. Domain age = now minus the RDAP `registration` event.
- **R11 Location data.** RDAP and RIPEstat give a country at best; city and region come only from ipinfo when it answers. The flag is the regional-indicator emoji built from the ISO country code, so no image assets are needed. With no city or region, show the country only. Never guess.
- **R12 Indicators strip (risk strip) rule, pure function.** Red: an InternetDB tag of `tor`, `vpn`, `proxy`, `malware`, `c2` or `compromised`, or `vulns.length > 0`. Amber: any other InternetDB tag (for example `cloud`, `hosting`, `self-signed`, `starttls`), or 5 or more open ports. Gray: no signal or no data. The label always reads "Indicators" with the reasons listed (for example "tor · 3 ports"), never "score" or "VirusTotal". Domains use their resolved IP's signals; hashes use CIRCL's "known file" as informational (gray, with a note) and never red. Phase 04 finalises the tag list against real InternetDB tag values and records it in an ADR.
- **R13 VT file links for MD5 and SHA-1.** The brief names `/gui/file/{sha256}`. Default: use `/gui/file/{hash}` for all three hash types (VT's GUI is believed to accept MD5 and SHA-1 there). **Proposed** in ADR-0008; Phase 07 verifies it in the browser and, if it is false, MD5/SHA-1 cards use VT's search URL instead.
- **R14 Script layout.** Classic scripts sharing one namespace, `globalThis.NXI = { extract, lookup, card, ... }`. Pure logic (`extract.js`, the normalisers and risk rule in `lookup.js`, the link builders) has no DOM access, so `node:test` can load it in a `vm` context. No dependencies, no build step, no `package.json` dependencies (a `package.json` is allowed only for `"scripts"` convenience, with zero dependencies).
- **R15 Popover behaviour.** Opens on left-click (and Enter/Space on a focused IOC; *Space selects instead since §4.9 E4*), anchored about 12 px right of and below the pointer (keyboard: next to the item), clamped inside the viewport with an 8 px margin, flipping side when needed. It dismisses on a click outside, Esc or page/pane scroll. Focus moves into the card and returns to the IOC on close; the card has `role="dialog"` and a label. One card at a time.
- **R16 Motion and audio.** Subtle 120–180 ms fade and scale on the card and the pane updates; `prefers-reduced-motion: reduce` removes the transforms and transitions. Hover blips use a short Web Audio sine (about 40 ms, low gain), are **off by default**, have a header toggle remembered in `localStorage`, and create the `AudioContext` only after a user gesture.
- **R17 Themes.** *(Palette superseded by §4.6 B2, Phase 03a.)* Dark (default, matching the sketch: charcoal background, green panes, orange buttons) and light. The initial theme follows `prefers-color-scheme` unless the user picked one, which is remembered in `localStorage`. Brand colours: VirusTotal blue and IPinfo blue/teal, with exact hex values verified by Phase 05 from each brand's public site or press kit, never guessed. Text on them must meet WCAG AA contrast.
- **R18 Content Security Policy (meta tag).** `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src https:; base-uri 'none'; form-action 'none'`. `connect-src` has to be `https:` because rdap.org redirects to many registry RDAP servers. Phase 02 verifies that `'self'` scripts load over `file://` in Chromium and Brave; if they do not, it records the working variant in an ADR.

### 4.3 Security and privacy baseline (applies to every phase)
- **S1 No HTML injection.** Pasted text and every API response are untrusted. Render with `textContent` and `createElement` only; never `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval` or `new Function`. `scripts/check.mjs` enforces this.
- **S2 Only on click, only the clicked value** *(amended by §4.13: with Auto-research on, listed IPs, CIDRs and domains are also looked up in the background)*. No network request during extraction or on page load. A lookup sends only the clicked IOC (or its resolved IP) to the sources in §2.1, and nothing when "Live lookups" is OFF (A5). Pasted text never leaves the page.
- **S3 Fixed endpoints.** Request URLs are built from a fixed template per source, with the IOC value validated by the extractor and URL-encoded. No user-controlled host. `scripts/check.mjs` fails on a `fetch(` call outside `src/lookup.js`.
- **S4 No secrets, no keys, no telemetry.** No API keys anywhere, no analytics, no third-party scripts, fonts or CDNs. `localStorage` holds only the theme, audio and live-lookups preferences (and, since §4.13, the Auto-research preference `nxi.auto`), never IOCs or text.
- **S5 Link-outs.** Every external link uses `target="_blank" rel="noopener noreferrer"` with a URL built from a fixed template and the raw validated value.
- **S6 Repo hygiene.** No real customer or incident data in tests or samples: use documentation ranges (RFC 5737/3849), reserved domains (`example.com`) and well-known public infrastructure (e.g. `8.8.8.8`, `1.1.1.1`) for fixtures. gitleaks runs in CI.

### 4.6 Amendment v2 (2026-12-15 13:36 CST, Phase 03a): NXIOC branding and the Nx theme
Overrides R17's palette and A3's "orange"; everything else in R16–R18 and A3 stands. ADR-0013.
- **B1 Name.** The product is **NXIOC Extractor** (page title, header, README, NOTICE and living docs). The document prefix stays `NXI`.
- **B2 Look.** The theme mirrors Nick's Nx-Bookmarks page: light `--bg #f4f6fa`, `--panel #fff`, accent `#3b6cf6`; dark `--bg #12151d`, `--panel #1a1f2b`, accent `#7a9bff`; sticky glass header with `backdrop-filter` blur and a glowing accent line; accent title (glowing in dark); 10 px panels; bordered 8 px buttons with an accent hover border; IOC rows and count pills like its menu nodes. Text colours are nudged where needed for WCAG AA (light muted `#5d6882`, light accent `#3563e9`, dark muted `#959fb8`); the animation keeps the exact reference colours (`--fx-accent`, `--fx-muted`).
- **B3 Buttons (A3).** Raw / Defanged / Copy all keep their behaviour; the pressed display mode is a solid accent button, the others are panel buttons, Copy all is accent-soft; all lift 2 px on hover (120 ms).
- **B4 Background motion (R16).** `src/fx.js` draws the reference's canvas: 60 px grid, 40–120 drifting particles linked under 120 px, pointer push, links and halo within 150 px, a slow scan line. Decorative (`aria-hidden`), no input handling, off and hidden under `prefers-reduced-motion: reduce`, paused while the tab is hidden, colours follow the theme.
- **B5 Sounds.** Still off by default (R16). Phase 05 uses the reference's voices: hover 1500→2100 Hz sine 50 ms; click 700→380 Hz triangle 110 ms with 2600→1800 Hz sine 30 ms.

### 4.7 Amendment v3 (2026-12-15 14:02 CST, Phase 04): lookup engine
Overrides the RIPEstat RIR URL in §2.1 and extends R8/R9. ADR-0014, ADR-0015.
- **C1 RIPEstat RIR URL.** `https://stat.ripe.net/data/rir/data.json?resource={ip}&lod=2` (`lod=1` returns only the RIR name; `lod=2` adds allocation status and country).
- **C2 Source states.** `pending`, `ok`, `empty` (valid "no data"), `unavailable`, `hidden`. Values that disagree between sources are kept side by side with their source (`from`/`alt`), never merged.
- **C3 Indicators tag list (R12 final).** Red: `tor`, `vpn`, `proxy`, `malware`, `c2`, `compromised`, `doublepulsar`, or any CVE. Ignored: `pqc` (post-quantum TLS, present on most HTTPS hosts). Amber: any other tag, or 5+ open ports.
- **C4 Observed limits.** InternetDB rate-limits a burst of about 40 quick lookups from one address with HTTP 429 (`retry-after` about an hour); the card then shows Exposure as unavailable. rdap.org sometimes takes over 8 s to reach a registry (seen once for RIPE), so the RDAP row can time out and be skipped.

### 4.8 Amendment v4 (2026-12-15 14:23 CST, Phase 05): card behaviour and the header link
Extends R15 and the header layout. ADR-0016, ADR-0017, ADR-0018.
- **D1 Header link (owner request).** An optional button left of "Live lookups", configured by `CUSTOM_LINK_LABEL` and `CUSTOM_LINK_URL` at the top of `src/app.js`. Hidden unless the trimmed label has at least 2 characters and the URL is an absolute `http(s)` URL. Opens in a new tab with `rel="noopener noreferrer"`; sends nothing from the page.
- **D2 Dismissal (R15).** Clicks on the Raw/Defanged/Copy all buttons and the header toggles keep the card open; a click on the open card's own row closes it; scrolls in the first 150 ms after opening are ignored.
- **D3 Brand colours (R17).** VirusTotal `#0b4dda` with a white label; IPinfo `#3091cf` with a `#1e283a` label (AA large text). Sources in ADR-0016.

### 4.9 Amendment v5 (2026-12-15 17:01 CST, Phase 06a): block message and click-to-copy
Owner request (change request "Capturing IOC to clipboard"). ADR-0019. Amends R15 (Space) and extends D2.
- **E1 Preamble setting.** `const PREAMBLE = 'SOC please block: '` at the top of `src/app.js`, beside the custom-link settings (ADR-0018 pattern). No in-page editing, nothing stored. Shown in a two-line `button#preamble` directly above "Extracted IOCs", in the same grid column (same width at every breakpoint): line 1 the preamble (monospace, ellipsis), line 2 the selection count; its accessible name carries both.
- **E2 Selection.** A native checkbox starts every row (`tabIndex -1`, labelled "Select <value> for the block message"); selected rows show the tick, an accent bar and a `--selected` fill (AA in both themes; never red, never a verdict). Selection is a `Set` of lower-cased values in memory only (no storage, no request). Re-extraction keeps selections still present and drops the rest; paged rows render ticked.
- **E3 Message.** `PREAMBLE` without trailing whitespace on line 1 (omitted when empty), then the selected IOCs one per line, in list order (IPs, domains, hashes), in the current Raw/Defanged mode; `\n` line endings, no trailing newline. Recomputed on every read (`NXI.selection.message()`). Clicking the pane (or Enter/Space on it) copies it; with no selection it copies nothing and says so.
- **E4 Row gestures (amends R15).** Left-click and **Enter** on a row copy its value in the current mode (first, inside the gesture) and open the card. **Space** on a focused row toggles its selection and no longer opens the card. A checkbox click only selects. D2 extended: pointerdown on a checkbox or the preamble pane keeps an open card.
- **E5 Hover popup.** `div#preamble-tip` (`role="tooltip"`, `aria-describedby` from the pane), shown on pointer enter/move near the cursor via `positionCard` (12 px offset, 8 px margin) and on keyboard focus anchored to the pane; hidden on pointer leave, blur and Esc. Text only, `pre-wrap`, `pointer-events: none`, at most 20 IOC lines then "… and N more"; with no selection, the preamble line plus "(no IOCs selected)". No fade under reduced motion.

### 4.10 Amendment v6 (2026-12-15 18:14 CST, Phase 06b): adding IOCs from the card
Owner request (`/phase-add`, 2026-12-15 17:53 CST). ADR-0020 and its Phase 06b addendum. Extends D2 and E2.
- **F1 Fields and Add button.** Only items rows labelled **Hostnames** (Exposure, on IP cards and in a domain card's resolved-IP Exposure) and **A record(s)** (Resolves to) carry an Add button, and only when at least one of their values is a valid IP or domain. One `button.card-btn.card-add` per row, after the values: `Add` (one value not yet listed), `Add N` (several), `Added` (`aria-disabled="true"`, still focusable, when every value is listed). Its accessible name says what it does ("Add 2 hostnames to Extracted IOCs"); its title lists the values. State is derived from the list on every paint, never kept on a node.
- **F2 Validation and dedupe.** Each value is trimmed (one trailing root dot dropped) and classified with `NXI.extract.classify` (IPv4 with its reserved label, IPv6 lower-cased, domain lower-cased and checked against the TLD snapshot); anything else is never added and is still shown verbatim on the card (S1). Dedupe uses extraction's own keys (`NXI.extract.key`: IPv6 on its expanded form, domains case-insensitive) against the last extracted result and earlier adds. Adding makes no request (S2).
- **F3 Placement, colour and marker.** Added rows go in their type group **after** the extracted rows, in the order added; group headings read "Domains (3, 1 added)". They carry class `is-added`, `data-added-from`, a violet value and left bar on a violet fill (`--added`, `--added-soft`, AA in both themes, never red/amber/green), and a marker pill "added" whose title and screen-reader text say "Added from the <value> card (<field>)", so colour is not the only cue. A selected added row keeps both cues: the selected fill and blue bar plus a violet bar and violet value.
- **F4 Lifetime and removal.** In memory only (S4). Kept across memo edits; **extracted wins**: when the memo comes to contain an added value, it becomes an ordinary extracted row and the added entry is dropped from the store (not hidden). Each added row has a `button.added-remove` ✕ (`tabIndex -1`); **Delete** or **Backspace** on a focused added row removes it and focus moves to the next row (the previous one at the end). Removing also drops it from the selection. A memo emptied to whitespace clears every added IOC; a reload clears them.
- **F5 Same behaviour.** Added rows are ordinary rows for click/Enter (copy, then card), Space and the checkbox (selection), Raw/Defanged, Copy all and the block message (both in list order), paging and the private/reserved marker (a reserved added IP makes no lookup). The ✕ never copies, opens a card or plays the click voice.
- **F6 Card stability.** A list re-render (Add, ✕, Delete, memo edit) keeps the IOC pane's `scrollTop`, calls `NXI.card.holdScroll()` first so a scroll event it causes does not dismiss the card (150 ms window, the same as the open grace), and calls `NXI.card.syncList(findRow)` after, which points the card at the new row node for its value (so Esc returns focus to it and a same-row click still toggles) and repaints the Add buttons. Pointerdown on `.added-remove` keeps the card open (D2).

### 4.11 Amendment v7 (2026-12-15 18:54 CST, Phase 07): hardening limits
Extends R7, R9 and §3 ("never a crashed card"). ADR-0021.
- **G1 Card limits.** A displayed value is clipped to 200 characters with `…`; a list row shows up to 50 values and at most 600 characters inline, the rest up to 500 behind "N more", then "(N more not shown)". The Indicators strip lists at most 6 tags, then "+N more tags"; its level still counts every tag. Only the display is clipped; the session cache keeps what the source returned, and the Add button sees every value.
- **G2 Response cap.** A response body over 2,000,000 characters is a failed source (R9), not parsed.
- **G3 Memo wrap.** Above 256 KiB the memo is `wrap="off"`, switched synchronously in its `input` handler; below, `soft`. Measured in Phase 07: a 2 MiB paste's longest task fell from 0.5–0.7 s (Chromium) and 4.9–5.2 s (Brave) to 0.34–0.49 s; extraction itself stays at about 100 ms (R7).

### 4.12 Amendment v8 (2026-12-15 19:43 CST, Phase 07a): CIDR blocks as an IOC type
Owner request (`/phase-add`, 2026-12-15 19:08 CST). ADR-0022 and its Phase 07a addendum; ADR-0012 addendum. **Supersedes the CIDR-related parts of R4** (a `/len` after an address no longer ends the IP), **R5** (four groups), **R13 and §2.2** (no VirusTotal page for a range; IPinfo only where a range page exists) and extends §4.10 (F1, F3).
- **H1 Type and grammar.** One IOC type `cidr` for both families. In pasted text: a valid IPv4 or strict IPv6 address (R4; `::` alone counts here, so `::/0` is a CIDR), then `/`, then a decimal length with no leading zero, `0`–`32` (IPv4) or `0`–`128` (IPv6), then a boundary that is not a token character, not `/` and not `.` followed by a letter or digit (a sentence's final `.` is fine). The token must start at the address (an IPv4 may be the last `:`-part, as in `src:192.0.2.0/24`). Defanged forms work through R3 (`203[.]0[.]113[.]0/24`). A length out of range, a leading zero, a following `/` or `.`+digit, or an address right after `://` (a URL host, including refanged `hxxp`) keeps the pre-07a result: the bare IP. Dates and paths without an address (`10/12/2024`, `/24/`) yield nothing. A CIDR replaces its bare address; the same address written on its own elsewhere is still an IP.
- **H2 Value, dedupe, reserved, defang.** The value is as written (IPv6 lower-cased; host bits are kept: `203.0.113.45/24`). Dedupe key: the normalised network, `c4:<network>/<len>` or `c6:<expanded network>/<len>`, first spelling kept (`NXI.extract.key`). Reserved label: `classifyIp` of the **network address** (`10.0.0.0/8` "private (RFC 1918)", `0.0.0.0/0` and `::/0` "unspecified"). Defanged: the address part by R2, `/len` unchanged (`203.0.113[.]0/24`, `2001:4860:[:]/32`). `NXI.extract.classify` accepts a standalone CIDR string; `NXI.extract.cidrNetwork(value)` gives the normalised network form.
- **H3 List.** `extract()` returns a `cidrs` group between `ips` and `domains`; the list, Copy all and the block message read IPs, **Networks (CIDR)**, Domains, Hashes. Chip `CIDR`. Every CIDR row's `title` states its size ("/24 · 256 addresses"; IPv6 "/32 · 2^96 addresses"). Prefixes shorter than **/16 (IPv4)** or **/32 (IPv6)** get a neutral dashed `broad` marker (muted text colour, never red/amber) with the size in its title and screen-reader text: a size cue, not a verdict. Reserved CIDRs get the private/reserved marker (R6).
- **H4 Add on the CIDR row.** Extends F1: the Network section's **CIDR** value row (IP cards, a domain card's resolved-IP Network, and a CIDR card) carries the F1 Add button after its value; the visible text and its `(RIPEstat: …)` alternative are unchanged. Candidates are **every CIDR the row shows**: the primary value split on `,` plus each other source's alternative, each validated with `NXI.extract.classify` (type `cidr` only; anything else is shown, never added). Nouns "CIDR block(s)". Provenance (F3) names the source too: "Added from the 8.8.8.8 card (CIDR, RDAP)" / "(CIDR, RIPEstat)". Everything else in §4.10 applies unchanged.
- **H5 CIDR card.** Clicking a CIDR opens a network-only card: RDAP (`rdap.org/ip/<network>/<len>`) and RIPEstat prefix overview and RIR (`resource=<network>/<len>`), queried with the **normalised network** and a **literal `/`** (rdap.org answers 400 to `%2F`); no InternetDB, no ipinfo request. Sections: **Location** (country only) and **Network**; no Exposure; Indicators gray ("No signals"). Reserved CIDRs (H2) make no request (R6); Live lookups off and the cache behave as for any type.
- **H6 Launch links for ranges.** VirusTotal has no range page: no VT button for a CIDR, and the Reputation block reads "No reputation page for ranges; open an address from the range instead". IPinfo: `https://ipinfo.io/ips/<network>/<len>` **only for IPv4 `/8`, `/16` and `/24`**, the only lengths ipinfo serves a range report for (Phase 07a probe of 21 prefixes; every other length and every IPv6 prefix answers 404 with its home page). A card with no launch button has no footer (it ends with the Reputation block).

### 4.13 Amendment v9 (2026-12-23 09:13 CST, Phase 08a): auto-research
Owner request (`/phase-add`, 2026-12-23 08:07 CST; intake answers 08:13 CST). ADR-0024 and its Phase 08a addendum. **Amends S2** (requests are no longer only on click) **and S4** (one more preference key). Everything else in S2 holds: no request on page load or during extraction itself, pasted text never leaves the page, only validated IOC values (or a domain's first public A record, R10) are sent, reserved values never leave (R6), and Live lookups OFF sends nothing (A5).
- **I1 Control and default.** A header toggle **Auto-research** (`button.toggle.check#toggle-auto`, `aria-pressed`) right after Live lookups, with a drawn checkbox cue (empty box / accent box with ✓) so its state reads without colour. First-use state: `const AUTO_RESEARCH_DEFAULT = true` in the settings block at the top of `src/app.js`; once toggled, the choice is kept in `localStorage` as `nxi.auto` and wins over the constant. While Live lookups is OFF the control is shown disabled (`aria-disabled="true"`, dashed and muted, still focusable, a click changes nothing) and keeps its own state.
- **I2 What is researched.** With Live lookups ON and Auto-research ON, every listed **IPv4, IPv6, CIDR and domain** (with the domain's resolved IP, R10), extracted rows first (IPs, Networks (CIDR), Domains), then rows added from cards (§4.10) in list order. **Hashes are never auto-researched** (they load on click, as before). Reserved, invalid and already cached values are skipped and spend no delay.
- **I3 Cascading timer.** One background IOC at a time. The first starts `settleMs` (1000 ms) after the last list change, so typing does not research fragments; each list change restarts this settle time. The next starts `AUTO_RESEARCH_DELAY_MS` (default 5000) after the previous background IOC's record is done (a domain is done when its resolved IP is), and only when the global request queue is idle. Values below 1000 ms are raised to 1000; a value that is not a finite number means 5000. R8's per-request gap (250 ms), timeout (8 s), single request in flight and session cache are unchanged.
- **I4 Clicks win.** A click goes through the normal lookup and jumps the queue (R8 prioritise); its value then has a cache record, so the scheduler skips it. The request in flight is never aborted for a click. A click on an already researched IOC renders from the cache with 0 requests.
- **I5 List changes and stopping.** A new list (paste, edit, Add, ✕) replaces the background list; dropped values are not researched (the cache keeps what it has); a background IOC in flight finishes. Auto-research OFF or an emptied memo cancels (nothing new starts). Live lookups OFF aborts everything as before (A5) and cancels; Live back ON with Auto-research ON restarts from the current list.
- **I6 Rate-limit pause.** An HTTP 429 from Shodan InternetDB (background or click) is recorded on the entry (`rateLimited: ['internetdb']`, still rendered "unavailable", R9) and **pauses auto-research for the rest of the page session**: nothing more is queued, the cue reads "paused: Shodan rate limit" and the status line says so once. Clicks keep working. ipinfo's 401/403/429 (`hidden`, R9) is expected and does not pause. No retry, no `retry-after` handling.
- **I7 Progress cue and notice.** A short count beside the control (`3/14`: listed values whose lookups are done / eligible values), hidden when idle or finished, not a live region (the button's `aria-describedby`). The header notice states what leaves the page in each state: Auto ON: "Pasting starts background lookups of IPs, CIDRs and domains (one every 5 s) at Google DNS, Shodan InternetDB, RIPEstat, RDAP registries and ipinfo; clicking a hash also queries CIRCL. Pasted text never leaves this page; only the IOCs do." (the real delay); Auto OFF: the 1.0.0 text; Live OFF: "Live lookups are off: nothing leaves this page."
- **I8 API.** `NXI.lookup.prefetch(iocs, { delayMs })`, `cancelPrefetch()`, `prefetchStatus()` → `{ active, done, total, paused, reason }`, `onPrefetch(fn)`, `clampDelay(v)`; `configure({ settleMs })` for tests and QA. `fetch(` stays only in `src/lookup.js` (S3).

### 4.4 Repository and publication requirement (mandatory)
The project lives in a single Git repository, private on GitHub (A4), ready to publish. It must contain and keep accurate: README, LICENSE (MIT), NOTICE, THIRD_PARTY_NOTICES, SECURITY, CONTRIBUTING, CODE_OF_CONDUCT, CHANGELOG, .gitignore, .editorconfig, .github/ (CI, templates, Dependabot for GitHub Actions only), and docs/. There is no container, so `.dockerignore` is omitted (ADR-0009). Private data never gets committed; `.gitignore` and gitleaks enforce this.

### 4.5 Owner questions (status as of 2026-12-15 06:38 CST)
1. **Decided.** Prefix: `NXI` (A1).
2. **Decided.** Hash CORS: try, then degrade (A2).
3. **Decided.** Buttons: Raw / Defanged / Copy all (A3).
4. **Decided.** Repo: private GitHub, MIT (A4).
5. **Decided.** Opsec: notice plus "Live lookups" toggle, default ON (A5).
6. **Decided.** Browsers: Chromium plus Brave (A6).
7. **Decided.** Delivery: `file://`, classic scripts (A7).
8. **Open (Needed by Phase 08).** Making the repo public: default is to keep it private. Ask Nick at release.

### 4.14 Amendment v10 (2026-12-23 09:34 CST, Phase 08b): AbuseIPDB launch button
Owner request (`/phase-add`, 2026-12-23 08:07 CST). ADR-0025 and its Phase 08b addendum. **Extends §2.2 and H6.**
- **A1 Button.** Cards end with **AbuseIPDB** after VirusTotal and IPinfo (`target="_blank" rel="noopener noreferrer"`), a link-out only: the page never requests AbuseIPDB and shows no score.
- **A2 Types and URLs.** IPv4/IPv6 `https://www.abuseipdb.com/check/<ip>` (IPv6 `:` literal); domain `…/check/<domain>` (AbuseIPDB redirects to the report of the resolved address); CIDR `…/check-block/<network>/<len>` only for IPv4 `/24`–`/31` and IPv6 `/52`, `/56`, `/64`, `/96`, `/120`, `/127` (other lengths land on the AbuseIPDB home page). Hashes: none.
- **A3 Reputation text.** "Reputation checks live on VirusTotal and AbuseIPDB", "…on VirusTotal" or "…on AbuseIPDB" (a CIDR) according to the buttons present; the old range text only when neither exists.
- **A4 Colour.** `#ff0000` from the AbuseIPDB logo file, black label (5.25:1).

### 4.15 Amendment v11 (2026-12-23 10:03 CST, Phase 08c): research buttons on every IOC row
Owner request (`/phase-add`, 2026-12-23 08:20 CST). ADR-0026 and its Phase 08c addendum. **Extends §2.2, D2 and E4.**
- **L1 Placement.** Every IOC row, extracted and added, ends at its far right with its type's launch links, in the card footer's order: **VT** (VirusTotal), **IPinfo**, **AbuseIPDB**. Both are built from one list, `NXI.links.all(ioc)`, so a row and its card always offer the same set. Always visible; aligned in one right-hand column across rows and groups, one fixed slot per site (an absent site leaves its slot empty). On an added row the ✕ sits just before the group. A CIDR with no verified range page has no group.
- **L2 Links.** Real anchors to the fixed templates with the raw validated value (R2, S5), `target="_blank" rel="noopener noreferrer"`, `aria-label`/`title` "Open <value> on <site> (new tab)". Reserved IOCs keep theirs (R6: a navigation, not a request). Defanged mode changes the row text only.
- **L3 Gestures.** A click (left, middle, Ctrl/⌘) inside `.row-launch` only navigates: no copy, no card, no selection change, no click voice; the rest of the row behaves as E2 (ADR-0019). `KEEP_OPEN` includes `.row-launch`, so an open card stays open (ADR-0017).
- **L4 Keyboard.** The row buttons are `tabIndex -1`, like the checkbox and ✕, so Tab order is unchanged (one stop per row); keyboard users reach the same links through the card (Enter); screen readers list them as named links.
- **L5 Look.** About 0.72rem labels in `--text` on a transparent fill (AA on every row fill), a neutral `--muted` border as the button's 3:1 boundary and a 3 px left stripe in the brand colour (decoration: the label names the site). Hover lift and border brighten (none under reduced motion); global focus ring.
- **L6 Rendering.** Rows use `content-visibility: auto` (`contain-intrinsic-block-size: auto 31px`), so rows outside the pane skip style, layout and paint; a 500-row page (1,500 buttons) renders no slower than 1.0.0's rows without buttons (`docs/NXI_QA.md` §14).
