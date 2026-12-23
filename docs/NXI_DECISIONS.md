# NXI: Architecture Decision Log

Lightweight ADRs. Append new decisions at the bottom, and never rewrite history: to reverse a decision, add a new entry that supersedes the old one. Every phase that makes a non-trivial technical choice adds an entry here. Timestamps are `YYYY-MM-DD HH:MM TZ` from `date '+%Y-%m-%d %H:%M %Z'`; a status change (for example `Proposed` → `Accepted`, or `Superseded by ADR-00NN`) is noted in the entry with its own timestamp.

| ID | Timestamp | Decision | Status | Phase |
|---|---|---|---|---|
| ADR-0001 | 2026-12-15 06:38 CST | Project prefix `NXI` | Accepted | 00 |
| ADR-0002 | 2026-12-15 06:38 CST | Hash lookups: try CIRCL hashlookup, degrade silently on CORS failure; no proxy | Accepted (observed in Chromium and Brave 2026-12-15 18:54 CST, Phase 07) | 00 |
| ADR-0003 | 2026-12-15 06:38 CST | Orange buttons = Raw / Defanged / Copy all | Accepted | 00 |
| ADR-0004 | 2026-12-15 06:38 CST | Private GitHub repo, MIT licence | Accepted (private half superseded by ADR-0023, 2026-12-15 20:58 CST) | 00 |
| ADR-0005 | 2026-12-15 06:38 CST | Third-party notice plus "Live lookups" toggle, default ON | Accepted | 00 |
| ADR-0006 | 2026-12-15 06:38 CST | Browser QA: Chromium and Brave | Accepted | 00 |
| ADR-0007 | 2026-12-15 06:38 CST | `file://` delivery with classic scripts, no ES modules, no build | Accepted | 00 |
| ADR-0008 | 2026-12-15 06:38 CST | VT `/gui/file/{hash}` for MD5 and SHA-1 as well as SHA-256 | Accepted 2026-12-15 18:54 CST (verified in Phase 07) | 00 |
| ADR-0009 | 2026-12-15 06:38 CST | Omit `.dockerignore` (no container) | Accepted | 00 |
| ADR-0010 | 2026-12-15 06:38 CST | CSP meta tag with `connect-src https:` | Accepted 2026-12-15 07:23 CST (verified in Phase 02; enforcement re-verified 2026-12-15 18:54 CST, Phase 07) | 00 |
| ADR-0011 | 2026-12-15 12:34 CST | Long IOC lists: 500 rows per group, then "Show N more" | Accepted | 03 |
| ADR-0012 | 2026-12-15 12:34 CST | Extraction matching rules beyond the spec grammar | Accepted (rule 10 added 2026-12-15 19:43 CST, Phase 07a) | 03 |
| ADR-0013 | 2026-12-15 13:29 CST | Product name NXIOC Extractor; Nx-Bookmarks look supersedes the sketch palette | Accepted | 03a |
| ADR-0014 | 2026-12-15 14:02 CST | Indicators rule: final InternetDB tag list (`pqc` ignored, `doublepulsar` red) | Accepted | 04 |
| ADR-0015 | 2026-12-15 14:02 CST | Lookup engine details: RIPEstat `rir` at `lod=2`, literal `:` in URLs, per-field provenance, `pending` state, `abortPending` | Accepted | 04 |
| ADR-0016 | 2026-12-15 14:23 CST | Launch-button brand colours from each brand's own logo file; IPinfo label meets AA as large text | Accepted | 05 |
| ADR-0017 | 2026-12-15 14:23 CST | Card interaction details: display/header controls keep the card open, same-row click toggles, Tab trap, scroll grace, layout-size positioning | Accepted | 05 |
| ADR-0018 | 2026-12-15 14:23 CST | Owner-configured header link button (label and URL set at the top of `src/app.js`) | Accepted | 05 |
| ADR-0019 | 2026-12-15 16:51 CST | Block message, row selection and click-to-copy: click copies and opens the card, row checkbox selects, one IOC per line, follows Raw/Defanged, `PREAMBLE` constant | Accepted (intake; implemented 2026-12-15 17:01 CST, Phase 06a) | 06a |
| ADR-0020 | 2026-12-15 17:58 CST | Add IOCs from the card to the list: one "Add" per Hostnames / A records row, added IOCs in their type group with a distinct non-verdict colour and provenance marker, kept until removed (✕) or the memo is emptied | Accepted (intake; implemented 2026-12-15 18:14 CST, Phase 06b) | 06b |
| ADR-0021 | 2026-12-15 18:54 CST | Hardening from Phase 07 QA: clip card values and lists, cap tag reasons and response size, stop soft-wrapping a memo over 256 KiB | Accepted | 07 |
| ADR-0022 | 2026-12-15 19:15 CST | CIDR blocks as an IOC type: card Add on CIDR rows, a "Networks (CIDR)" list group, CIDRs extracted from pasted text, a network-only card (RDAP + RIPEstat), every CIDR shown is added | Accepted (intake; implemented 2026-12-15 19:43 CST, Phase 07a; addendum) | 07a |
| ADR-0023 | 2026-12-15 20:58 CST | Repository is public from the 1.0.0 release (supersedes the private half of ADR-0004) | Accepted | 08 |
| ADR-0024 | 2026-12-23 08:13 CST | Auto-research: prefetch lookups for every listed IP, CIDR and domain on a cascading timer (default 5 s between IOCs), header control on by default from `AUTO_RESEARCH_DEFAULT`, last choice remembered (`nxi.auto`), Live lookups off wins; amends S2 | Accepted; implemented (addendum 2026-12-23 09:13 CST) | 08a |
| ADR-0025 | 2026-12-23 08:13 CST | AbuseIPDB launch button for IPs, domains and CIDRs, link-out only, each URL form browser-verified | Accepted (implemented Phase 08b) | 08b |
| ADR-0026 | 2026-12-23 08:28 CST | Research (launch) buttons on every IOC row: far right, always visible, compact labels with a brand-colour accent, same set as the card footer | Accepted (2026-12-23 10:03 CST: implemented, addendum) | 08c |

---

## ADR-0001: Project prefix `NXI`
**Recorded.** 2026-12-15 06:38 CST (Phase 00)
**Context.** Project documents need a short prefix that is unique among Nick's projects.
**Options considered.** `NXI` (from the repo folder `nxioc`); `IOC` (from the tool name).
**Decision.** `NXI`.
**Consequences.** Documents are named `NXI_*`; the vault note is `NXI Implementation Plan.md`.

## ADR-0002: Hash lookups degrade silently on CORS failure
**Recorded.** 2026-12-15 06:38 CST (Phase 00)
**Context.** A curl probe showed `hashlookup.circl.lu` answering every origin (including the OPTIONS preflight) with `Access-Control-Allow-Origin: https://hashlookup.circl.lu`, so browser fetches from this app will almost certainly be blocked. It is the only keyless hash source named in the brief.
**Options considered.** (a) Keep the fetch and degrade on failure; (b) drop the hash fetch and make hash cards link-out only; (c) an optional self-hosted CORS proxy.
**Decision.** (a). Nick's choice: the call stays (CIRCL might change its headers), failure is silent per spec R9, and the Hash section shows "unavailable from keyless source" plus the VT button.
**Consequences.** Hash cards will usually show no live data; the README lists this as a known limitation. Each hash click will log a CORS error in DevTools, which is expected and documented. Phase 07 records the observed browser behaviour here.

**Observed (Phase 07, 2026-12-15 18:54 CST).** Chromium 155 and Brave 156 over `file://` (origin `null`) and headed Brave over `http://127.0.0.1`: every MD5, SHA-1 and SHA-256 lookup failed with `net::ERR_FAILED`, CORS error `AllowOriginMismatch` (ACAO `https://hashlookup.circl.lu`), in 155–798 ms; the Hash section showed "unavailable from keyless source" and the VirusTotal button; nothing reached the UI as an error. Brave Shields made no difference. Decision stands. Details: `docs/NXI_QA.md` §3.5.

## ADR-0003: Orange buttons = Raw / Defanged / Copy all
**Recorded.** 2026-12-15 06:38 CST (Phase 00)
**Context.** The sketch shows three orange buttons but describes only two display modes.
**Options considered.** Raw/Defanged/Copy all; Raw/Defanged/Export; Raw/Defanged/Clear.
**Decision.** Raw/Defanged/Copy all. Raw and Defanged form a two-state toggle (`aria-pressed`); Copy all copies the visible list in the current mode, one IOC per line, grouped as displayed.
**Consequences.** Export and Clear are not in v1 (they could be added with `/phase-add`).

## ADR-0004: Private GitHub repo, MIT licence
**Recorded.** 2026-12-15 06:38 CST (Phase 00)
**Context.** The phased method expects a GitHub-ready repo and a licence.
**Decision.** Private GitHub repo created in Phase 01, MIT licence. Making it public requires Nick's explicit in-session confirmation (owner question 8).
**Consequences.** Standard governance files apply.

## ADR-0005: Third-party notice plus "Live lookups" toggle (default ON)
**Recorded.** 2026-12-15 06:38 CST (Phase 00)
**Context.** A click sends the IOC to Google, Shodan, RIPE NCC, rdap.org and the registry it redirects to, ipinfo and CIRCL. Resolving a domain makes Google's resolvers query the domain's own authoritative nameservers, which an adversary may control and monitor (a tip-off risk).
**Options considered.** Notice plus toggle (default ON); notice only; toggle default OFF.
**Decision.** A one-line notice naming the third parties, plus a header "Live lookups" toggle, default ON, persisted in `localStorage`. With the toggle OFF, cards make no requests and show the value, type, gray indicators and launch buttons.
**Consequences.** The primary mode still works as briefed; analysts handling sensitive cases can turn it off. The README explains the DNS tip-off risk.

## ADR-0006: Browser QA in Chromium and Brave
**Recorded.** 2026-12-15 06:38 CST (Phase 00)
**Decision.** Final QA runs in Chromium and Brave. Brave Shields may block some sources (fingerprinting or tracker lists); record what it does rather than working around it.
**Consequences.** Edge and Firefox are untested and listed as such in the README.

## ADR-0007: `file://` delivery, classic scripts, no build
**Recorded.** 2026-12-15 06:38 CST (Phase 00)
**Context.** "Vanilla, no frameworks/build/deps". Chromium refuses ES module scripts from `file://` origins.
**Options considered.** Classic scripts opened by double-click; ES modules behind a local static server.
**Decision.** Classic `<script>` tags in dependency order, sharing `globalThis.NXI`. Works from `file://` and from any static server.
**Consequences.** No `import`/`export` in `src/`. Tests load the files into `node:vm` contexts. The page origin is `null` under `file://`; endpoints with ACAO `*` accept it (spec R1).

## ADR-0008: VT file link for every hash type
**Recorded.** 2026-12-15 06:38 CST (Phase 00)
**Context.** The brief names `/gui/file/{sha256}`, but the extractor also finds MD5 and SHA-1 values.
**Decision (Accepted 2026-12-15 18:54 CST).** Use `https://www.virustotal.com/gui/file/{hash}` for MD5, SHA-1 and SHA-256. Phase 07 opens one of each in the browser and marks this Accepted, or supersedes it with a search URL for the types VT does not resolve.
**Consequences.** Until it is verified, the README must not claim MD5/SHA-1 links work.

**Verification (Phase 07, 2026-12-15 18:52 CST, Brave 156 headed).** `/gui/file/d41d8cd98f00b204e9800998ecf8427e` (MD5) and `/gui/file/da39a3ee5e6b4b0d3255bfef95601890afd80709` (SHA-1) both redirect inside VirusTotal's GUI to `/gui/file/e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`, the file report of the empty file (title "VirusTotal - File - e3b0…"); the SHA-256 link opens the same report directly. No change to `links.js`; the README now says the links work for every hash type.

## ADR-0009: No `.dockerignore`
**Recorded.** 2026-12-15 06:38 CST (Phase 00)
**Context.** The method's governance list includes `.dockerignore`; this project has no container.
**Decision.** Omit it. Add it if a container is ever introduced.

## ADR-0010: Content Security Policy with `connect-src https:`
**Recorded.** 2026-12-15 06:38 CST (Phase 00)
**Context.** rdap.org redirects to many registry RDAP servers (any gTLD/ccTLD registry for domains), so a host allowlist for `connect-src` would break domain RDAP.
**Decision (Accepted 2026-12-15 07:23 CST).** Meta CSP per spec R18. Phase 02 verifies that `script-src 'self'` and `style-src 'self'` load the files over `file://` in Chromium and Brave, and records the result here (Accepted, or superseded with the variant that works).
**Consequences.** Injection is still blocked by S1 and the CSP's script policy; network egress is limited to HTTPS.

**Enforcement re-verified (Phase 07, 2026-12-15 18:54 CST).** A scratch copy of the page with an inline `<script>`, an `<img onerror>` handler and a remote `<script src="https://example.com/x.js">`, in Chromium 155 and Brave 156 over `file://`: none ran, `securitypolicyviolation` fired for each (`script-src-elem` inline and remote, `script-src-attr`), the remote script was blocked before any connection, and the app's own scripts still loaded. `docs/NXI_QA.md` §6.

**Verification (Phase 02, 2026-12-15 07:23 CST).** Chromium and Brave (headless, driven over the DevTools protocol, `file://`): the stylesheet and all seven scripts loaded under the policy with zero console, log or exception entries; toggles worked and preferences (`nxi.theme`, `nxi.sound`, `nxi.live`) survived a reload in both, so `localStorage` works over `file://` and no in-memory fallback is needed. No variant of the policy was required.

## ADR-0011: Long IOC lists are paged, 500 rows per group
**Recorded.** 2026-12-15 12:34 CST (Phase 03)
**Context.** R7: rendering a long list must not freeze the page; Phase 03 picks progressive `requestAnimationFrame` chunks or a capped list with "Show N more".
**Options considered.** (a) Render everything in rAF chunks of about 500: the page stays responsive, but a 2 MB paste can yield 25,000+ rows, a very large DOM, slower Raw/Defanged toggles and a list nobody scrolls. (b) Render the first 500 rows of each group and add a "Show N more (M hidden)" button that appends the next 500.
**Decision.** (b). Group headings always show the full count; Copy all always copies the full list, not only the rendered rows. "Show more" moves focus to the first new row.
**Consequences.** The DOM stays bounded (at most about 1,500 rows until the user asks for more); Raw/Defanged updates rendered rows in place in a few ms (measured 2–3 ms with 560 rows). Phase 05 delegates clicks on `#iocs li.ioc`, so paging needs no extra wiring. Measured in Chromium and Brave: a 2 MB paste with about 27,000 IOCs produced long tasks of 109–156 ms.

**Correction (2026-12-15 13:36 CST, Phase 03a).** Those numbers under-measured: headless Chromium skipped rendering because nothing animated, so the browser's own layout of 2 MB of text in the memo `textarea` was not counted. With frames forced (Phase 03a's canvas, or an empty `requestAnimationFrame` loop on Phase 03's code) the paste produces one 380–770 ms task plus the 130–155 ms extraction. The list paging decision stands; the textarea cost is a Phase 07 follow-up.

## ADR-0012: Extraction matching rules beyond the spec grammar
**Recorded.** 2026-12-15 12:34 CST (Phase 03)
**Context.** R4 defines the grammar, but real text needs a few tie-breakers the spec does not settle. Each rule below is a choice in favour of fewer false positives; none invents data.
**Decision.**
1. **File-extension TLDs.** `md`, `zip`, `mov`, `sh`, `py`, `rs`, `so`, `ps`, `pub`, `java`, `pm` and `cab` are real TLDs and also common file extensions, so `readme.md` would otherwise match. A name ending in one of them is extracted only with context: it was written defanged (`evil[.]zip`), it follows `://` (URL host) or it follows `@` (email domain). Popular TLDs that are also extensions but mostly seen as domains (`ai`, `app`, `pl`, `cc`, `one`) are not on the list.
2. **Hashes** must be bounded by non-alphanumeric characters (not merely non-hex), so a 32-hex run inside a base64 blob or an identifier like `x<hex>` does not match; `_`, `.`, `:`, `=`, `-` and whitespace are boundaries. All-digit runs are ignored (a real MD5 is all digits with probability about 3 × 10⁻⁷; long numeric IDs are common).
3. **Underscores** belong to a token, so `exa_mple.com` and `_dmarc.example.com` yield nothing instead of the fragments `mple.com` and `dmarc.example.com`.
4. **Letters of space-separated alphabets** (Latin with diacritics, Greek, Cyrillic, combining marks) next to a token make it part of a word: `bücher.de` yields nothing, not `cher.de`. CJK, Hebrew, Arabic and emoji are boundaries, so `访问example.org获取` yields `example.org`.
5. **IPv4 ranges** written `198.51.100.1-198.51.100.20` yield both ends.
6. **Reserved ranges** add, beyond the R6 list: 0.0.0.0/8 "this network", 192.0.0.0/24 IETF protocol assignments, 198.18.0.0/15 benchmarking, 240.0.0.0/4 reserved, fec0::/10 site-local (deprecated) and ::ffff:0:0/96 IPv4-mapped. Lookups on these are meaningless, so Phase 04 skips them like the others.
7. **IPv6 de-duplication** compares the expanded address, so `2001:db8::1` and `2001:DB8:0:0:0:0:0:1` are one IOC; the first spelling (lower-cased) is shown.
8. **Input cap.** Text beyond 5 MiB (5,242,880 characters) is not scanned; the list shows a notice. The cut falls on whitespace near the cap, so no token is split.
9. **Refanging** also understands `{dot}` and `[://]`, beyond the R3 list.
**Consequences.** A few true positives need context (a bare `evil.zip` in prose is missed; written defanged or as a URL it is found). The rules are pinned by `tests/extract.test.mjs`; changing one is a new ADR.
**Addendum 2026-12-15 19:43 CST (Phase 07a, ADR-0022).** 10. **CIDR blocks.** An address followed by `/<length>` (no leading zero; ≤ 32 for IPv4, ≤ 128 for IPv6) and a boundary (not a token character, not `/`, not `.` + alphanumeric) is a CIDR, which replaces the bare address. **URL-path exception:** an address right after `://` (a URL host, refanged `hxxp` included) keeps `/…` as a path, so `hxxp://203.0.113.45/24` still yields the IP `203.0.113.45`. A bad length, a leading zero, `/24/` or `/24.5` also keep the bare IP. `::` alone is still not an address, but `::/len` is a CIDR. CIDRs dedupe on the normalised network. Pinned by `tests/cidr.test.mjs`; the golden sample gained `198.51.100.0/24` (26 IOCs).

## ADR-0013: Product name NXIOC Extractor; Nx-Bookmarks look supersedes the sketch palette
**Recorded.** 2026-12-15 13:29 CST (Phase 03a planning)
**Context.** Nick tried the Phase 03 build and asked to brand it "NXIOC Extractor" and to make its theme, feel and subtle animations mirror his Nx-Bookmarks page. Spec R17 tied the dark theme to the sketch (charcoal, green panes, orange buttons) and A3 called the buttons "orange".
**Decision.** The product is **NXIOC Extractor** in the UI and all living documents (the `NXI` prefix and the `nxioc` folder stay; verbatim source quotes and history are not rewritten). The Nx-Bookmarks visual language (its light/dark palettes, glass header with accent line, 10 px panels with hover lift, pill inputs, animated canvas background) replaces the sketch palette; the three buttons keep their Raw / Defanged / Copy all roles in the accent colour. The layout (three areas, left to right) stays as sketched. Sounds stay off by default (R16), with the reference blip voices handed to Phase 05.
**Consequences.** Spec amendment in Phase 03a; `scripts/contrast.mjs` is reworked for the new variables; a `src/fx.js` canvas background is added and must honour reduced motion, the CSP and `file://`.

## ADR-0014: Indicators rule: final InternetDB tag list
**Recorded.** 2026-12-15 14:02 CST (Phase 04)
**Context.** R12 named the red tags and said Phase 04 finalises the list against real InternetDB values. Captured responses (tests/fixtures) and a survey of public addresses showed: `8.8.8.8` → `pqc`; GitHub Pages `185.199.108.153` → `pqc`; a Cloudflare address behind `example.com` → `cdn`; DFRI Tor exits (`171.25.193.25` and seven others from the Tor Project's bulk exit list) → `tor`, `pqc`, sometimes `self-signed`. `pqc` (the host offers post-quantum TLS key exchange) is on almost every modern HTTPS host, so treating it as "any other tag → amber" would turn Google DNS amber. Shodan's published tag vocabulary also includes `doublepulsar` (a detected implant) besides `compromised`.
**Options considered.** (a) R12 as written (`pqc` → amber); (b) ignore `pqc` only; (c) a full allow-list of amber tags (brittle as Shodan adds tags).
**Decision.** (b), with one addition to the red list. **Red:** `tor`, `vpn`, `proxy`, `malware`, `c2`, `compromised`, `doublepulsar`, or `vulnCount > 0`. **Ignored (no signal, still listed in the Exposure section):** `pqc`. **Amber:** any other tag (seen: `cdn`, `self-signed`; documented: `cloud`, `hosting`, `starttls`, `database`, `scanner`, `honeypot`, …) or 5 or more open ports. **Gray:** no signal, no data or InternetDB 404. Reasons list red tags, then other tags, then "N CVEs", then "N ports" (ports are listed whenever there are any, even at gray). Domains use the resolved IP's exposure; hashes are always gray, with "known file (CIRCL hashlookup)" as the note when CIRCL knows it. No reason mentions VirusTotal or a score. Lists are exported as `NXI.lookup.RED_TAGS` and `IGNORED_TAGS`.
**Consequences.** `example.com` (Cloudflare, `cdn`, 13 ports) shows amber, as the rule intends for hosting/CDN infrastructure. A new benign-but-ubiquitous Shodan tag would need another ADR to join `IGNORED_TAGS`. Pinned by `tests/lookup.test.mjs`.

## ADR-0015: Lookup engine details
**Recorded.** 2026-12-15 14:02 CST (Phase 04)
**Context.** Building `src/lookup.js` against captured responses settled several details the spec leaves open or gets slightly wrong.
**Decision.**
1. **RIPEstat `rir` uses `lod=2`**, not the brief's `lod=1`: at `lod=1` the call returns only the RIR name, while the brief expects "allocation type, country". `lod=2` adds `status` (e.g. `ALLOCATED`), `country` and `registration` from the same endpoint (spec amendment §4.7 C1).
2. **`:` stays literal in request and link URLs.** Values are `encodeURIComponent`-ed and then `%3A` is turned back into `:` (`NXI.links.encodeSegment`). rdap.org answers 400 to `2001%3A4860%3A4860%3A%3A8888` and 200 to the literal form; `:` is a valid path character (RFC 3986 `pchar`), and every other reserved character stays encoded (S3, S5).
3. **Per-field provenance instead of merging.** Each section object carries its fields plus `from` (field → source id of the value shown) and `alt` (field → list of `{ value, source }` from sources that disagreed). The first source to answer wins the main slot (sources run in a fixed order: RDAP, RIPEstat prefix, RIPEstat RIR, InternetDB, ipinfo), and nothing is ever combined into a new value (R11). `location` holds `cc` (ISO code) and `flag`, and `city`/`region` only from ipinfo; no source returns a country *name*, so the card may format one from `cc` (e.g. `Intl.DisplayNames`) but the engine never stores one.
4. **Source states** are `pending` (queued or in flight; added to the spec's list so the card knows what is still loading), `ok`, `empty` (valid "no data": InternetDB 404, CIRCL 404, NXDOMAIN, no records), `unavailable` and `hidden` (ipinfo 401/403/429). `sectionState(entry, name)` reduces them to `loading` / `ready` / `unavailable` per card section.
5. **Skips are not cached.** `run()` returns a fresh `{ status:'done', skipped }` for `reserved`, `live-off` and `invalid` (a value that fails a type-specific sanity pattern, as defence in depth behind the extractor), so turning Live lookups on later performs the lookup. `abortPending()` (for the card when Live lookups is switched off mid-load) empties the queue, aborts the request in flight and forgets unfinished entries (marked `cancelled`).
6. **Domain chain.** The first A record, if `NXI.extract.classifyIp` says it is public, runs through the normal IP pipeline as its own cache entry (so clicking that IP later costs nothing); its jobs are inserted right after the domain's remaining jobs. A reserved first A record is reported as `resolved: { ip, skipped:'reserved', reserved:<label> }` with no request. Without the classifier the chain is skipped (`skipped:'unclassified'`), failing closed.
7. **No request headers.** `fetch` gets only `method`, `mode:'cors'`, `credentials:'omit'`, `referrerPolicy:'no-referrer'`, `cache:'default'`, `redirect:'follow'` and the abort signal, so every call stays a CORS "simple request" (no preflight).
**Consequences.** Phase 05 renders from `sections` and `sources` and skips the `from`/`alt` keys when listing fields (or shows `alt` values as "(source: value)"). Pinned by `tests/lookup.test.mjs`.

## ADR-0016: Launch-button brand colours from each brand's own logo file
**Recorded.** 2026-12-15 14:23 CST (Phase 05)
**Context.** Spec §2.2 and R17 ask for VirusTotal and IPinfo launch buttons in each brand's colours, verified from a public source, never guessed, with AA-contrast labels. Neither company publishes a press-kit hex page that answered (ipinfo.io/brand is 404).
**Options considered.** (a) Read the fills of each company's own logo file served from its site; (b) use VT's `theme-color` meta (`#3f51b5`, a Material indigo for the app chrome, not the logo); (c) pick visually similar colours.
**Decision.** (a). VirusTotal `#0b4dda`: the only fill in https://www.virustotal.com/gui/images/favicon.svg (the VT mark, linked as the site icon). IPinfo `#3091cf` (mark) and `#1e283a` (wordmark): the two fills in https://website-cdn.assets.ipinfo.io/_next/static/media/logo-positive.0a4ba892.svg (the logo used on https://ipinfo.io/). Both fetched 2026-12-15 14:23 CST. VT label white on `#0b4dda` = 6.80:1 (AA). IPinfo label in its navy wordmark colour on its blue = 4.28:1, which meets AA for **large text** only; the labels are 1.2rem bold (19.2 px ≥ 18.66 px), so they qualify, and `scripts/contrast.mjs` checks this pair at 3:1. White on `#3091cf` would be 3.45:1, so navy is the better brand pairing.
**Consequences.** Brand colours are the same in both themes (`--vt-*`, `--ipinfo-*`). Trademark note in THIRD_PARTY_NOTICES. If a brand changes its logo, update the variables and this ADR.

## ADR-0017: Card interaction details
**Recorded.** 2026-12-15 14:23 CST (Phase 05)
**Context.** R15 says the card dismisses on any outside click, but the Phase 05 prompt also asks that toggling Raw/Defanged while a card is open updates its header, and A5 that switching Live lookups off mid-load shows the "Live lookups are off" note. With strict outside-click dismissal neither is reachable by mouse.
**Decision.**
1. A pointerdown inside the display buttons (`.actions`: Raw, Defanged, Copy all) or the header toggles (`.toggles`: custom link, Live lookups, Sounds, Theme) does **not** dismiss the card. Every other outside pointerdown does.
2. Clicking the open card's own row closes it (toggle) instead of closing and immediately reopening.
3. The card is `role="dialog"` with `aria-labelledby` on its value; focus moves to it on open (`preventScroll`), Tab and Shift+Tab cycle inside it, and Esc or the ✕ button closes it and returns focus to the row. After an outside click, focus stays where the user clicked.
4. Scroll events (window or either pane, captured at the document) close the card, except scrolling inside the card and during the first 150 ms after opening (the opening click's own focus can scroll the pane).
5. Positioning uses the card's layout size (`offsetWidth`/`offsetHeight`), not `getBoundingClientRect()`: the 150 ms open animation scales the card to 97 %, which under-measured it and let it overhang the edge by a few pixels (found in browser QA). The first placement chooses a side; later placements (ResizeObserver, window resize) keep it and only clamp.
6. Keyboard opens anchor the card just right of the value text at the row's top edge.
**Consequences.** Phase 07's keyboard and dismissal checks test these rules.

## ADR-0018: Owner-configured header link button
**Recorded.** 2026-12-15 14:23 CST (Phase 05; Nick's request during the phase)
**Context.** Nick asked for a button to the left of "Live lookups" whose label and destination URL are defined in the heading of the JavaScript file, hidden when the label has fewer than two characters.
**Decision.** Two constants at the top of `src/app.js`, `CUSTOM_LINK_LABEL` and `CUSTOM_LINK_URL`, both empty by default (so the button is hidden). `NXI.app.customLink(label, url)` trims the label and shows the button only when it has at least 2 characters **and** the URL parses as an absolute `http:` or `https:` URL (a `javascript:`, `data:`, `file:` or relative value hides it, S5). The button is an `<a class="toggle custom-link">` created with `textContent`, inserted before `#toggle-live`, opening in a new tab with `rel="noopener noreferrer"`. It is a plain navigation link: it makes no request itself and receives no IOC or pasted text (S2).
**Consequences.** Spec amendment §4.8 D1. Phase 06 documents the setting in the README and user guide. Editing the file is the only way to set it (no UI, nothing in `localStorage`, S4).

## ADR-0019: Block message, row selection and click-to-copy
**Recorded.** 2026-12-15 16:51 CST (intake for Phase 06a, `/phase-add`; decisions by Nick)
**Context.** Nick wants to mark the malicious IOCs in a mixed list and copy a ready-made message, "SOC please block:" followed by those IOCs, and to copy any single IOC by clicking it. A left-click on a row already opens the lookup card (R15, ADR-0017), so one row now carries three actions: open the card, copy, and select.
**Options considered (row gestures).**
| Option | Pros | Cons |
|---|---|---|
| Click copies **and** opens the card; checkbox selects | One click does both; checkbox is discoverable; no feature lost | Every card open also overwrites the clipboard |
| Click copies only; ⓘ button opens the card; checkbox selects | Clipboard changes only on intent | Changes the core click-to-enrich gesture (R15) |
| Click opens the card; Ctrl-click selects; copy icon per row | Today's click unchanged | Hidden gesture; extra icon per row |
**Decision.**
1. A left-click on a row copies its value **and** opens the card. A checkbox at the start of each row selects it for the block message.
2. The message is the preamble line followed by the selected IOCs, **one per line**.
3. Single copies and the message **follow the Raw/Defanged toggle**, as Copy all does (ADR-0003).
4. The preamble is a **JS constant only**: `PREAMBLE` at the top of `src/app.js`, default `SOC please block: ` (same pattern as ADR-0018). There is no in-page editing and nothing is stored (S4).
**Consequences.** Phase 06a implements this and amends R15 in spec §4.9. The defaults it settles (list order, keyboard selection, empty-selection behaviour, popup cap) are appended here as a Phase 06a addendum. Selection lives in memory only and causes no request (S2). Phase 07 covers it in its keyboard, accessibility and threat-model passes.
**Phase 06a implementation (2026-12-15 17:01 CST).** The intake decisions stand; the defaults were kept as planned:
- **List order**, not click order: the message follows the rendered list (IPs, domains, hashes), so it reads like the list Nick ticked from.
- **Trailing space:** line 1 is `PREAMBLE` with trailing whitespace removed (`SOC please block:`); an empty or whitespace-only preamble omits line 1 and the pane shows "(no preamble set)".
- **Empty selection:** clicking the pane copies nothing and says "No IOCs selected: tick the ones to block first." A bare preamble on the clipboard would be easy to paste by mistake.
- **Space key:** Space on a focused row toggles selection (listbox convention); Enter copies and opens the card. Checkboxes are `tabIndex -1`, so 500 rows do not add 500 tab stops.
- **Popup cap:** 20 IOC lines plus "… and N more" in the popup only; the clipboard always gets the full message.
- **`KEEP_OPEN`** in `card.js` is now `.actions, .toggles, .ioc-select, .preamble-pane`.
- **Selection key:** the lower-cased value, matching extraction's case-insensitive dedupe, so `Evil.Example.Net` and `evil.example.net` count as one selection across re-extractions.
- **State:** `createSelection()` in `app.js` (pure, tested in `node:vm`); the page exposes a read-only `NXI.selection` (`count()`, `values()`, `message()`). No "Clear" button was added (follow-up if wanted).


## ADR-0020: Add IOCs discovered on the card to the IOC list
**Recorded.** 2026-12-15 17:58 CST (intake for Phase 06b, `/phase-add`; decisions by Nick)
**Context.** A lookup card often shows more indicators than the one clicked: the Exposure section lists InternetDB **Hostnames** for an IP (and for a domain's resolved IP), and a domain's **Resolves to** section lists its **A records**. Nick wants an "Add" button next to these so the values join the "Extracted IOCs" list, shown in a different colour to mark where they came from, and then behave like any other IOC there (card, copy, selection, block message, Raw/Defanged, Copy all). The list is rebuilt from the memo on every edit (`bindMemo` → `IocList.render`), so added IOCs need their own in-memory store that survives re-extraction.
**Options considered.**
| Topic | Option | Pros | Cons |
|---|---|---|---|
| Fields | Hostnames + A records (chosen) | The values an analyst usually wants to pivot on or block | Nameservers/MX not addable |
| Fields | Also Nameservers and MX | Complete | Mostly shared, benign infrastructure; noise in a block list |
| Granularity | One Add per row (chosen) | Matches the request; one target; simplest card | Adds every value in the row; unwanted ones are removed in the list |
| Granularity | Per-value "+" or both | Precise | Busier card, many small targets |
| Placement | In the type group, after the extracted rows (chosen) | Groups, counts and list-order block messages stay by type | Separation is by colour and marker only |
| Placement | Separate "Added from cards" group | Very clear separation | Mixes IPs and domains; breaks type grouping |
| Lifetime | Kept across memo edits; ✕ removes one; emptying the memo clears all; reload clears (chosen) | Work is not lost on an edit; easy undo; a clean slate is one gesture away | One more control per added row |
| Lifetime | Until ✕ or reload only / dropped on any memo edit | Simpler | Stale rows after clearing / work lost on a typo fix |
**Decision.**
1. **Fields.** Only card rows labelled **Hostnames** (Exposure, InternetDB; on IP cards and in a domain card's resolved-IP Exposure) and **A record(s)** (Resolves to, domain cards) get an Add control. Nameservers, MX and every other field do not.
2. **Granularity.** **One "Add" button per row**, which adds every value in that row that passes the extractor's own checks (`NXI.extract.isIPv4`/`isIPv6`/`isDomain`, so the TLD snapshot applies) and is not already in the list. Invalid values are never added.
3. **Placement and look.** Added IOCs appear **in their type group** (IP addresses, Domains) **after** the extracted rows of that group, in a distinct colour (a new CSS variable pair, AA in both themes, never red/amber/green or any verdict-like hue, and never colour-only) with a small marker naming the origin (for example "added · via 8.8.8.8 Hostnames"). Group counts include them.
4. **Lifetime.** Added IOCs live **in memory only** (S4: never `localStorage`). They persist across memo edits, each added row has a **✕** that removes it, emptying the memo entirely clears all of them, and a reload clears them.
5. **Same behaviour.** Once added, a row is a normal IOC row: click/Enter copies and opens its card (lookups only on click, S2), Space and the checkbox select it for the block message, Raw/Defanged applies, Copy all and the block message include it in list order.
**Consequences.** Phase 06b implements this; defaults it settles (dedupe against extracted values, provenance text, keeping the open card open and its row reference valid across the list update, button states) go into a Phase 06b addendum here, with a spec amendment §4.10. The trust boundary "API response → IOC list" is new: values come from third-party JSON, so they are validated by the extractor and rendered with `textContent` only (S1). Phase 07's threat model and keyboard/a11y pass cover the Add button, added rows and their ✕.

**Phase 06b implementation (2026-12-15 18:14 CST).** No intake decision was reversed. Settled defaults:
- **Store and keys.** `NXI.app.createAdded()` (pure, `node:vm`-tested): `add(candidates, origin)` → `{ added, skipped: { duplicate, invalid } }`, `remove(value)`, `clear()`, `list()` (insertion order), `count()`, `has(value)` (extracted or added), `isAdded(value)`, `merge(extracted)`. Validation and dedupe use two new `NXI.extract` exports so there is one rule: `classify(value)` (a standalone value → the IOC object extraction would make, or null) and `key(ioc)` (extraction's own dedupe key, IPv6 on its expanded form). The card computes its candidates with the same pair. A test checks that every extracted IOC's key equals the key of its value classified alone.
- **Extracted wins.** `merge` drops an added value from the store when the extraction now contains it (dropped, not hidden: if the memo loses it again it is gone).
- **Wiring.** `IocList.show(extracted)` renders `added.merge(extracted)`; `addIocs(candidates, origin)` and `removeAdded(value)` re-render from the last extraction without re-running it. `bindMemo` calls `added.clear()` when the memo is empty or whitespace. The card reaches the list only through `NXI.iocList.addIocs` / `has` / `status`. Read-only `NXI.added` (`count`, `values`) for tests and QA.
- **Colour.** Violet: light `--added #7b2fbe` / `--added-soft #f3ebfc`, dark `#c9a2ff` / `#2a2340`. Ratios (light / dark): on its own fill 6.05 / 7.15, on the hovered row 5.95 / 6.45, on the selected fill 5.69 / 6.15, on the panel 7.02 / 7.92, on the page background (card Add button) 6.49 / 8.77; muted text on the added fill 4.80 / 5.61 (`scripts/contrast.mjs`).
- **Marker.** Visible text `added` (a pill), with "Added from the <value> card (<field>)" as its title and as off-screen text, instead of the longer visible "added · via 8.8.8.8 Hostnames" example, to keep rows one line in the narrow layout.
- **Remove key.** Delete and Backspace on a focused added row (no effect on extracted rows); focus then moves to the next row, else the previous one.
- **Button labels.** `Add` / `Add N` / `Added`, counting values not yet listed. `Added` uses `aria-disabled` rather than `disabled`, so a focused button stays focused inside the dialog after the click.
- **Card stays open.** `NXI.card.holdScroll()` (a 150 ms scroll-dismiss hold, called at the start of every `IocList.render`), `scrollTop` restored after the render, and `NXI.card.syncList(findRow)` at the end of every render to repoint `state.row` by value and repaint the Add buttons. Applied to all re-render paths, including Phase 06a's memo re-render (which had the same stale-row bug, recorded as a deviation in the Phase Log). `.added-remove` added to `KEEP_OPEN`.

## ADR-0021: Hardening from Phase 07 QA (card clipping, response cap, adaptive memo wrap)
**Recorded.** 2026-12-15 18:54 CST (Phase 07)
**Context.** The Phase 07 hostile-response test (stubbed `fetch`, every field hostile) rendered inert, as designed, but unusable: one card row held 58,892 characters, the card was 55,257 px tall and the indicators strip listed 50 tags. Responses had no size cap, and `uniq` was quadratic on 10,000-element arrays. Separately, the 2 MiB paste measurement (R7) found the browser's own layout of a soft-wrapped 2 MiB textarea costing one 509–711 ms task in Chromium and **4.9–5.2 s in Brave**, while extraction itself took about 100 ms.
**Options considered.** Card: (a) leave it, the card scrolls; (b) clip values and lists in the view model with honest counts; (c) clip in the normalisers. Memo: (a) leave it; (b) `wrap="off"` always; (c) switch to `wrap="off"` only above a size threshold, synchronously on `input`; (d) replace the textarea with a custom editor.
**Decision.** Card (b), so the cache keeps what the source returned and only the display is bounded: one value is clipped to `MAX_TEXT` 200 characters with an ellipsis; a list shows up to `ITEMS_VISIBLE` 50 values and at most `VISIBLE_CHARS` 600 characters inline (at least one value), the rest up to `ITEMS_MAX` 500 behind the existing "N more" disclosure, then "(N more not shown)"; the Add button still sees the full list. The indicators rule lists at most 6 tags, then "+N more tags" (its level still counts every tag). `lookup.js` treats a body over `maxResponseChars` 2,000,000 characters as a failed source and uses a `Set` in `uniq`. Memo (c): `NOWRAP_CHARS` 256 KiB; above it the memo gets `wrap="off"` in the `input` handler, before the browser's first layout of the new text, and goes back to `soft` when it shrinks. Normal pastes keep wrapping; a huge one scrolls sideways.
**Consequences.** Hostile card 2,799 px tall, scrolling inside its 797 px max height (QA §6). 2 MiB paste: long task 342–418 ms in Chromium (from 509–711) and 383–488 ms in Brave (from 4,873–5,174). `tests/hostile.test.mjs` covers the limits; `NXI.card.MAX_TEXT / ITEMS_VISIBLE / ITEMS_MAX / VISIBLE_CHARS` and `NXI.app.memoWrap / NOWRAP_CHARS` are exported for tests. The README and user guide mention the unwrapped large memo.

## ADR-0022: CIDR blocks as an IOC type (Add from the card, extraction, network-only card)
**Recorded.** 2026-12-15 19:15 CST (intake for Phase 07a, `/phase-add`; decisions by Nick)
**Context.** Nick asked for the Phase 06b **Add** button on the card's **CIDR** row (Network section). Grounding found that a CIDR is not an IOC type: `NXI.extract.classify('8.8.8.0/24')` is `null`, the list has only IPs, Domains and Hashes, and the tokenizer treats `/` as a boundary, so pasting `block 203.0.113.0/24` today yields only `203.0.113.0` and **silently drops the prefix**. A curl probe (2026-12-15 19:12 CST, `Origin: null`) showed that `rdap.org/ip/8.8.8.0/24` (302 to the registry, ACAO `*`) and both RIPEstat calls accept a prefix, while InternetDB (404) and ipinfo's JSON do not; rdap.org answers **400 to `%2F`** and 200 to a literal `/` (RIPEstat takes either), and IPv6 prefixes work the same way (`2001:4860::/32`). VirusTotal has no CIDR page; `ipinfo.io/ips/<cidr>` serves a page that has not been verified in a browser.
**Options considered.**
| Topic | Option | Pros | Cons |
|---|---|---|---|
| What Add adds | New CIDR IOC type in a "Networks (CIDR)" group (chosen) | A block request can name the range; reuses selection, block message, Copy all, Raw/Defanged | New type through extract, list, card, lookup |
| What Add adds | The network address as an IP | No new type | Loses the prefix; a block message would block one address |
| What Add adds | Straight into the block message | Small | The message would no longer be built from ticked list rows (ADR-0019) |
| Pasted CIDRs | Extract them from the memo as CIDRs (chosen) | Fixes the silent truncation; added and pasted CIDRs dedupe | Changes extraction rules and the golden test (ADR-0012) |
| Pasted CIDRs | Add only | Memo unchanged | The same text gives a bare IP from the memo and a CIDR from the card |
| CIDR card | Network-only card from RDAP + RIPEstat for the prefix (chosen) | Real data about the range: holder, ASN, allocation, range, country | No Exposure; launch buttons only where a real page exists |
| CIDR card | No lookups | Offline, simple | Nothing new for the analyst |
| CIDR card | Look up the network address as an IP | Reuses the IP card | Data about one address presented as the range's |
| Which values | Every CIDR the row shows, including another source's alternative (chosen) | The analyst picks the right range to tick; RIPEstat's announced prefix is often the narrower block target | More rows; unwanted ones are removed with ✕ |
| Which values | Primary value only | Fewer rows | Hides the alternative prefix |
| Which values | One button per CIDR | Precise | Breaks ADR-0020 #2 (one Add per row) |
**Decision.** (1) **CIDR is a new IOC type** (IPv4 and IPv6 prefixes) shown in a **"Networks (CIDR)"** group; an added CIDR follows ADR-0020 (violet, `added` marker with provenance, ✕, kept across memo edits, emptied memo clears, memory only). (2) **The memo extracts CIDRs**: an address followed by `/<length>` with a valid length becomes a CIDR instead of a bare IP; a slash after a URL host is still a path. (3) **Clicking a CIDR opens a network-only card**: RDAP and RIPEstat (prefix overview, RIR) queried with the prefix, Location (country only) and Network sections, no Exposure, no InternetDB or ipinfo request; reserved prefixes make no request (R6); launch buttons only for a page the phase verifies in a browser (no VirusTotal button unless VT has one). (4) **One Add per CIDR row adds every CIDR it shows**: the primary value(s) and other sources' alternatives, each added row's provenance naming its source.
**Consequences.** Extraction grammar, the list groups, `NXI.extract.classify/key/defang/format`, the added-IOC store, the card model, the lookup source table and URL encoding (a literal `/`, like `:` in ADR-0015) all gain a CIDR case; the launch-link rule "VirusTotal for every type" (spec §2.2, Definition of done) gets a CIDR exception; the threat model gains "a broad range entering a block message". Defaults for the remaining details (group position, value form, dedupe key, defang form, a cue for very broad prefixes, which card rows get Add) are in `prompts/NXI_phase-07a-cidr-iocs.md`; the phase records what it chose in an addendum here and a spec amendment.

**Addendum 2026-12-15 19:43 CST (Phase 07a): defaults taken and two findings.**
- **Type and value.** One type `cidr` for both families (the family is read from the value, no `family` field on the IOC object); value as written, IPv6 lower-cased; dedupe key `c4:`/`c6:` on the normalised network; reserved label from the network address; defang the address part, keep `/len`. Group `cidrs` after `ips` everywhere (list, Copy all, block message).
- **Broad cue.** A row `title` with the size on every CIDR; the `broad` marker below /16 (IPv4) or /32 (IPv6): dashed border in the muted text colour, which `scripts/contrast.mjs` already checks, so no new colour pair. Thresholds: a /15 is 131,072 addresses, past which a block is rarely what an analyst meant; /32 is the usual RIR allocation to an ISP.
- **Add on a value row.** The CIDR row stays a value row (`{ label, value, alt }`) with an `add` spec, and `renderRows` puts the Add button after the value, so the visible text and its `(RIPEstat: …)` alternative are unchanged. `ADDABLE` became per field (Hostnames and A records: IPs and domains, as before; CIDR: `cidr` only). The add spec carries a `sources` map (value → source label) and the store records it as `added.source`; the provenance names the source for **every** CIDR candidate, not only alternatives ("(CIDR, RDAP)"), since either source may supply the primary value.
- **Lookups use the normalised network** (`203.0.113.45/24` → `203.0.113.0/24` in the URL; the cache key stays the value). ARIN accepted host bits in a probe, but other registries need not.
- **Finding: IPinfo has range pages only for IPv4 /8, /16 and /24.** `ipinfo.io/ips/8.8.8.0/24`, `8.8.0.0/16`, `8.0.0.0/8` are "IP range details" reports in Chromium 155 and Brave 156; `/13`, `/17`, `/20`, `/21`, `/23`, `/25` and every IPv6 prefix tried answer 404 with the IPinfo home page. So `NXI.links.ipinfo` returns the range page only for those three lengths; otherwise no IPinfo button. VirusTotal: no button for a CIDR; the Reputation block says "No reputation page for ranges; open an address from the range instead". A card with no launch button renders no footer.
- **Finding: `::/0`.** The extractor rejects a bare `::` in text (R4), but with a prefix it is unambiguous, so `::/len` is accepted as a CIDR (reserved "unspecified": no request).

## ADR-0023: Repository is public from the 1.0.0 release
**Recorded.** 2026-12-15 20:58 CST (Phase 08, owner question 8, answered by Nick in session: "Make public now")
**Context.** ADR-0004 chose a private repository with the MIT licence and left public visibility to Phase 08. Before the release the repository was checked with `gh repo view antonizick/nxioc --json visibility,isPrivate` and already reported `PUBLIC` (not changed by Phase 08; by whom or when it was changed is not recorded here). A full-history `gitleaks detect` (74 commits, `.gitleaks.toml`) found no leaks at 20:57 CST, and the tree holds no secrets, personal data or real incident data (CLAUDE.md, spec S6).
**Options considered.**
| Option | Pros | Cons |
|---|---|---|
| Public (chosen) | Colleagues and the community can use, audit and report issues; MIT licence already applies | History and docs are visible to everyone; the maintainer owns support expectations |
| Stay private | Nothing exposed | Contradicts Nick's decision; sharing needs invitations or the zip |
**Decision.** The repository is public. No GitHub *release* was published (that needs its own yes); the tag `v1.0.0` marks 1.0.0.
**Consequences.** `SECURITY.md` reporting via GitHub private vulnerability reporting still needs enabling in repository settings (Nick). The private half of ADR-0004 no longer holds; the MIT licence stands.

## ADR-0024: Auto-research (prefetch lookups on a cascading timer)
**Recorded.** 2026-12-23 08:13 CST (`/phase-add` intake for Phase 08a; Nick's request and answers in session)
**Context.** Lookups start only on a click (S2, R8), so each first card waits while up to five sources answer in sequence. Nick wants cards to feel instant: research the listed IOCs in the background, controlled by a checked-by-default control whose default is a variable in the JavaScript. Constraints: Shodan InternetDB answers 429 for about an hour after roughly 40 quick lookups (spec §4.7 C4); keyless ipinfo is usually rate-limited (R9); resolving a domain can tip off an attacker watching its nameservers (ADR-0005, T10).
**Options considered.**
| Option | Pros | Cons |
|---|---|---|
| Cascading timer over every eligible IOC (chosen, Nick) | Every card eventually instant; one IOC at a time keeps the request rate low | A long list takes minutes; a limit can still be met on very long lists (mitigated by pausing on 429) |
| Count cap (first N IOCs) | Bounded requests per paste | Cards past N stay slow; Nick preferred researching all |
| Prefetch everything at once | Fastest | Trips InternetDB's limit on a typical report |
**Decision.**
1. With **Auto-research** on and Live lookups on, every listed IP, CIDR and domain (with the domain's resolved IP, R10) is researched in the background, **one IOC at a time**, the next starting `AUTO_RESEARCH_DELAY_MS` (default 5000) after the previous one finishes. A click always jumps the queue as today. Reserved, invalid and cached values are skipped.
2. **Hashes are not auto-researched** (Nick: "IPs, CIDRs, and Domains"); they load on click.
3. A header control **Auto-research**, on by default from `const AUTO_RESEARCH_DEFAULT = true` in the settings block of `src/app.js`; the user's last choice is remembered in `localStorage` as `nxi.auto` and overrides the constant (Nick: "Remember last choice"). S4's key list gains `nxi.auto`.
4. **Live lookups off wins:** no request of any kind, as today (ADR-0005). Auto-research off restores 1.0.0 behaviour exactly.
5. **S2 is amended**: with Auto-research on, listed IOCs leave the page without a click; the header notice must say so in each state. Pasted text still never leaves the page.
6. Defaults left to Phase 08a, with reasons in its prompt: scheduler in `src/lookup.js`, a ~1 s settle time before the first IOC, delay clamped to ≥ 1000 ms, pause for the session on the first InternetDB 429 (ipinfo limits do not pause), a visible checked cue and a non-announcing progress count.
**Consequences.** Spec amendment §4.13 and the threat model (T8, T10, T13) change in Phase 08a. README "Privacy and opsec" must tell analysts to untick Auto-research or turn Live lookups off for sensitive cases.

**Addendum (2026-12-23 09:13 CST, Phase 08a).** How the defaults in item 6 were built and checked:
- **Scheduler placement.** In `src/lookup.js`, which owns the queue and the cache, so `fetch` stays there (S3) and the scheduler can see when the queue is idle and when a record is done. `app.js` only passes the current list (`prefetch`) or stops it (`cancelPrefetch`).
- **Three gates.** The next background IOC starts only when (1) the settle time (1000 ms) after the last list change has passed, (2) the delay has passed since the previous background IOC was done, and (3) the queue is idle (a hook when the queue drains, no polling). Separate gates mean a list change during the 5 s wait never shortens the wait, and a clicked card never queues behind background jobs.
- **Progress from the cache.** `done` counts listed values whose record is done, including values the analyst clicked, so the count never runs backwards and a click is not researched twice.
- **Delay clamping.** `< 1000` → 1000 ms, not finite → 5000 ms (`NXI.lookup.clampDelay`, mirrored by `NXI.app.autoDelay` for the notice text).
- **429 pause.** Any InternetDB 429, background or click, pauses auto-research for the page session: Shodan's limit lasts about an hour (§4.7 C4), so more background traffic would only produce more "unavailable" cards. ipinfo's keyless 401/403/429 are expected (R9) and do not pause.
- **Checked cue.** Nick asked for a "radio button … checked". A lone radio cannot be unchecked, so it is a toggle button with checkbox semantics (`aria-pressed`) and a CSS-drawn box: empty when off, accent-filled with ✓ (U+2713 with the text-presentation selector) when on. A ☐/☑ glyph was tried first and rendered as a colour emoji in Chromium, so it was replaced. The ✓ is `--on-accent` on `--accent` (pair already AA-checked).
- **Progress cue.** A `span#auto-progress` beside the control, referenced by the button's `aria-describedby`, not a live region; only the pause is announced, once, through the status line.
- **Verified:** Chromium 159 and Brave 159 over `file://`, sample paste at 1500 ms and a 4-IOC run at the real 5000 ms (`docs/NXI_QA.md` §12).

## ADR-0025: AbuseIPDB launch button
**Recorded.** 2026-12-23 08:13 CST (`/phase-add` intake for Phase 08b; Nick's request and answer in session)
**Context.** Nick wants AbuseIPDB available "the same way we have VirusTotal": a button that opens the IOC's scoring page. AbuseIPDB's API needs a key, so only a link-out fits the keyless design. Its pages are `/check/<ip>`, `/check/<domain>` and `/check-block/<cidr>`; a curl probe (2026-12-23 08:12 CST) got a Cloudflare challenge (403) for all of them, so they can only be verified in a browser.
**Options considered.** IPs, domains and CIDRs (chosen); IPs and domains only; IPs only.
**Decision.** A launch button **AbuseIPDB** on IP, domain and CIDR cards, after VirusTotal and IPinfo, `target="_blank" rel="noopener noreferrer"`, URL from a fixed `https://www.abuseipdb.com/` template and the validated value (S5). Link-out only: the page never requests AbuseIPDB and never shows its score. Each URL form, and each CIDR prefix length, ships only after Chromium and Brave show that IOC's own report; anything unverified gets no button (the ADR-0022 IPinfo precedent). No button for hashes. Colour per ADR-0016 (from AbuseIPDB's own logo file, AA label), or a documented neutral style if none can be read.
**Consequences.** Spec amendment §4.14, THIRD_PARTY_NOTICES (service row and trademark), README link-out table and tests change in Phase 08b.
**Phase 08b addendum (2026-12-23 09:34 CST).** Verified in Chrome 159 (Claude in Chrome, a normal headed profile; the Cloudflare check passed by itself after a few seconds): `/check/8.8.8.8`, `/check/2001:4860:4860::8888` (title "… | Google LLC | AbuseIPDB"), `/check/example.com` (redirects to `/check/104.20.23.154`, the resolved address, Cloudflare), IPv4 `/check-block/…/24` to `/31` (report with the subnet's reported IPs), `/32` and IPv6 `/128` (redirect to `/check/…`). Home-page fallbacks: IPv4 `/8`, `/16`, `/17`, `/20`, `/23`; IPv6 `/48`, `/49`, `/55`. Working IPv6: `/52`, `/56`, `/64`, `/96`, `/120`, `/127`. Only these are shipped (`ABUSEIPDB_V4_LENGTHS`, `ABUSEIPDB_V6_LENGTHS`); /32 and /128 are not CIDR lengths this app produces as IOC rows. Colour: `#ff0000`, the no-symbol mark in https://www.abuseipdb.com/img/abuseipdb-logo.svg (other fills are gradients of white/black and `#4d4d4d` text); white on it is 4.0:1, so the label is black (5.25:1, AA). Footer order VirusTotal, IPinfo, AbuseIPDB; reputation text by buttons present (spec §4.14). **Not verified:** Brave headed (headless Chromium and Brave are blocked by AbuseIPDB: title "AbuseIPDB - Error"); left for Nick (Gate: review).

## ADR-0026: Research buttons on every IOC row
**Recorded.** 2026-12-23 08:28 CST (`/phase-add` intake for Phase 08c; Nick's request and answers in session)
**Context.** The VirusTotal, IPinfo and (Phase 08b) AbuseIPDB launch buttons exist only in the card footer, so opening an IOC's page takes a row click, the card and a second click. Nick asked for the research buttons "in line with the IOCs on the far right … without clicking into the popup window". A row click already copies the value and opens the card (ADR-0019), and the card's brand buttons meet contrast only as large text (IPinfo navy on blue, 4.28:1, ADR-0016).
**Options considered.**
| Option | Pros | Cons |
|---|---|---|
| Always visible (chosen) | One click from the list, as asked | Busier list |
| On hover/focus only | Cleaner list | Hidden until pointed at; touch and scanning suffer |
| Compact labels, brand accent (chosen) | AA-readable at small size in both themes; still recognisable | Less striking than the card buttons |
| Solid brand fills | Most recognisable | IPinfo (and maybe AbuseIPDB) fail AA at row size unless the brand label colour changes |
| Neutral, no brand colour | Simplest | Brands told apart by label only |
**Decision.** Every row, extracted and added, ends at its far right with its type's launch links, the same set and order as its card footer (VirusTotal, IPinfo, AbuseIPDB), always visible and aligned in one column. Labels are **VT**, **IPinfo** and **AbuseIPDB** in the theme text colour, with a brand-colour border or stripe (AA 4.5:1 for labels, 3:1 for the accent). They are real links (`target="_blank" rel="noopener noreferrer"`, raw value, S5). A click on them never copies, opens a card or selects. The card keeps its buttons. Placed after 08b so rows include AbuseIPDB from the start.
**Consequences.** Phase 08c writes spec amendment §4.15 and an addendum (shared link builder, alignment method, keyboard rule, contrast numbers). `KEEP_OPEN` gains `.row-launch`.

**Addendum (2026-12-23 10:03 CST, Phase 08c).**
1. **One builder.** `NXI.links.all(ioc)` → `[{ id, label, long, href }]` in footer order (vt, ipinfo, abuseipdb), each `href` from the existing `vt`/`ipinfo`/`abuseipdb` builders. The card model keeps `links` (by site) and gains `launch` (the list); the footer renders from `launch`, unchanged in look. Rows render from the same call.
2. **Alignment.** Rows are one flex line (`flex-wrap: nowrap`); the value span shrinks and wraps inside itself (`min-width: 0`, `overflow-wrap: anywhere`), chips and markers do not shrink. `.row-launch` is a three-column grid with fixed slots (2rem, 3.15rem, 5.1rem, measured from the label widths at 0.72rem: 27.7, 45.0 and 75.7 px), `margin-left: auto`, `flex: none`; each button sits in its site's column, so a domain's VT lines up with an IP's VT and a hash row's IPinfo and AbuseIPDB slots stay empty. On added rows the ✕ takes the free space and the group follows it. Below 520 px the row may wrap, the group staying right. Measured: one column at 1400, 1280 and 860 px in Chromium 159 and Brave (`qa_browser.mjs rows`), no horizontal scroll.
3. **Keyboard.** Row buttons are `tabIndex -1` (the checkbox/✕ pattern): Tab still visits each row once; Enter opens the card, whose footer has the same links as Tab stops. Arrow-key roving inside a row was considered and not done: it adds a second keyboard model to the list for links the card already offers.
4. **Colour treatment.** The brand colour cannot be the button boundary: `#0b4dda` (VT) is 2.42:1 on the dark panel and 1.88–2.19:1 on the dark row fills, and `#3091cf` (IPinfo) is 2.80–3.46:1 on the light fills. So labels are `--text` on a transparent fill (AA on `--panel`, `--accent-soft`, `--selected`, `--added-soft` in both themes; lowest 10.43:1), the boundary is a 1 px `--muted` border (3:1 on the same fills; lowest 4.51:1), and the brand colour is a 3 px left stripe, decoration beside a label that names the site. `scripts/contrast.mjs` checks the label and border pairs and prints the stripe ratios as "info". Brand colours unchanged (ADR-0016).
5. **Rendering cost.** 1,500 extra anchors on a 500-row page first doubled the render (Chromium: 71 → 140 ms synchronous, 133 → 238 ms to paint). `content-visibility: auto` on `.ioc` (block size hint `auto 31px`) skips off-screen rows; the same page now takes 50 ms / 134 ms, at or below 1.0.0 without buttons (QA §14). Building the groups costs about 7 ms per 500 rows. Off-screen row heights are estimated until first shown, so a long list's scrollbar may adjust slightly while scrolling; the card's scroll dismissal is unaffected (no row changes size while the user is not scrolling).
