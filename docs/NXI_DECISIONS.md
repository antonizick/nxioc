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
