# NXI: Architecture Decision Log

Lightweight ADRs. Append new decisions at the bottom, and never rewrite history: to reverse a decision, add a new entry that supersedes the old one. Every phase that makes a non-trivial technical choice adds an entry here. Timestamps are `YYYY-MM-DD HH:MM TZ` from `date '+%Y-%m-%d %H:%M %Z'`; a status change (for example `Proposed` → `Accepted`, or `Superseded by ADR-00NN`) is noted in the entry with its own timestamp.

| ID | Timestamp | Decision | Status | Phase |
|---|---|---|---|---|
| ADR-0001 | 2026-12-15 06:38 CST | Project prefix `NXI` | Accepted | 00 |
| ADR-0002 | 2026-12-15 06:38 CST | Hash lookups: try CIRCL hashlookup, degrade silently on CORS failure; no proxy | Accepted | 00 |
| ADR-0003 | 2026-12-15 06:38 CST | Orange buttons = Raw / Defanged / Copy all | Accepted | 00 |
| ADR-0004 | 2026-12-15 06:38 CST | Private GitHub repo, MIT licence | Accepted | 00 |
| ADR-0005 | 2026-12-15 06:38 CST | Third-party notice plus "Live lookups" toggle, default ON | Accepted | 00 |
| ADR-0006 | 2026-12-15 06:38 CST | Browser QA: Chromium and Brave | Accepted | 00 |
| ADR-0007 | 2026-12-15 06:38 CST | `file://` delivery with classic scripts, no ES modules, no build | Accepted | 00 |
| ADR-0008 | 2026-12-15 06:38 CST | VT `/gui/file/{hash}` for MD5 and SHA-1 as well as SHA-256 | Proposed (Phase 07 verifies) | 00 |
| ADR-0009 | 2026-12-15 06:38 CST | Omit `.dockerignore` (no container) | Accepted | 00 |
| ADR-0010 | 2026-12-15 06:38 CST | CSP meta tag with `connect-src https:` | Accepted 2026-12-15 07:23 CST (verified in Phase 02) | 00 |
| ADR-0011 | 2026-12-15 12:34 CST | Long IOC lists: 500 rows per group, then "Show N more" | Accepted | 03 |
| ADR-0012 | 2026-12-15 12:34 CST | Extraction matching rules beyond the spec grammar | Accepted | 03 |
| ADR-0013 | 2026-12-15 13:29 CST | Product name NXIOC Extractor; Nx-Bookmarks look supersedes the sketch palette | Accepted | 03a |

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
**Decision (Proposed).** Use `https://www.virustotal.com/gui/file/{hash}` for MD5, SHA-1 and SHA-256. Phase 07 opens one of each in the browser and marks this Accepted, or supersedes it with a search URL for the types VT does not resolve.
**Consequences.** Until it is verified, the README must not claim MD5/SHA-1 links work.

## ADR-0009: No `.dockerignore`
**Recorded.** 2026-12-15 06:38 CST (Phase 00)
**Context.** The method's governance list includes `.dockerignore`; this project has no container.
**Decision.** Omit it. Add it if a container is ever introduced.

## ADR-0010: Content Security Policy with `connect-src https:`
**Recorded.** 2026-12-15 06:38 CST (Phase 00)
**Context.** rdap.org redirects to many registry RDAP servers (any gTLD/ccTLD registry for domains), so a host allowlist for `connect-src` would break domain RDAP.
**Decision (Accepted 2026-12-15 07:23 CST).** Meta CSP per spec R18. Phase 02 verifies that `script-src 'self'` and `style-src 'self'` load the files over `file://` in Chromium and Brave, and records the result here (Accepted, or superseded with the variant that works).
**Consequences.** Injection is still blocked by S1 and the CSP's script policy; network egress is limited to HTTPS.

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

## ADR-0013: Product name NXIOC Extractor; Nx-Bookmarks look supersedes the sketch palette
**Recorded.** 2026-12-15 13:29 CST (Phase 03a planning)
**Context.** Nick tried the Phase 03 build and asked to brand it "NXIOC Extractor" and to make its theme, feel and subtle animations mirror his Nx-Bookmarks page. Spec R17 tied the dark theme to the sketch (charcoal, green panes, orange buttons) and A3 called the buttons "orange".
**Decision.** The product is **NXIOC Extractor** in the UI and all living documents (the `NXI` prefix and the `nxioc` folder stay; verbatim source quotes and history are not rewritten). The Nx-Bookmarks visual language (its light/dark palettes, glass header with accent line, 10 px panels with hover lift, pill inputs, animated canvas background) replaces the sketch palette; the three buttons keep their Raw / Defanged / Copy all roles in the accent colour. The layout (three areas, left to right) stays as sketched. Sounds stay off by default (R16), with the reference blip voices handed to Phase 05.
**Consequences.** Spec amendment in Phase 03a; `scripts/contrast.mjs` is reworked for the new variables; a `src/fx.js` canvas background is added and must honour reduced motion, the CSP and `file://`.

