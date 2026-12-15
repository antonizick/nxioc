# Changelog

All notable changes to this project are documented here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning: [SemVer](https://semver.org/). Release headings carry a timestamp (`YYYY-MM-DD HH:MM TZ`).

## [Unreleased]

### Fixed
- CI (found in Phase 03): runs `node --test tests/*.test.mjs` (Node 22 does not accept a directory there); the 2 MiB performance test uses a looser budget under `CI`.

### Changed
- Branding and theme (Phase 03a): the product is now **NXIOC Extractor**. The look mirrors the Nx-Bookmarks page (light/dark palettes, glass header with an accent glow line, panels, accent buttons with hover lift, icon toggles for Sounds and Theme, list fade-in) and replaces the sketch's charcoal/green/orange palette (spec §4.6, ADR-0013). `scripts/contrast.mjs` checks the new variables (all AA). The three buttons use class `btn-action`.
- IOC pane (Phase 03): `#iocs` is no longer an `aria-live` region; a separate `#status` line announces counts and copy results. The IOC pane scrolls internally instead of growing the page. `scripts/contrast.mjs` also checks text on the hovered-row background.

### Added
- Keyless lookup engine and launch links (Phase 04): `NXI.links` (VirusTotal for every IOC type, IPinfo for IPs) and `NXI.lookup` (source table for RDAP, RIPEstat prefix/RIR, Shodan InternetDB, ipinfo, Google DNS A/MX/NS and CIRCL hashlookup; one global sequential queue with a 250 ms gap, 8 s timeouts and `prioritize`; in-memory session cache with synchronous replay; silent failure states `ok`/`empty`/`unavailable`/`hidden`; domain → first public A record → IP pipeline; reserved and Live-lookups-off skips; `abortPending`; pure normalisers with per-field provenance; indicators rule with the final tag list, ADR-0014; `flag(cc)`; `_stats()`). Captured API fixtures with an index (`tests/fixtures/`), `tests/lookup.test.mjs`, `tests/links.test.mjs`, `scripts/smoke_lookup.mjs`. ADR-0015 and spec amendment §4.7.
- `.gitleaks.toml` (Phase 04): default rules plus a value-and-path allowlist for the public Snap Store signing-key ID inside the CIRCL hashlookup fixtures.
- Sample (Phase 04): a public Tor exit relay address (`171.25.193[.]25`), so QA sees a red indicators strip; the golden test now expects 25 IOCs.
- Animated canvas background `src/fx.js` (Phase 03a): grid, drifting linked particles, pointer halo, scan line; off under reduced motion, paused in hidden tabs.
- Extraction core and IOC list (Phase 03): pure `NXI.extract` (refanging of `[.]` `(.)` `{.}` `[dot]` `(dot)` `[:]` `[at]` `[@]` `hxxp(s)`; IPv4, strict IPv6, TLD-checked domains from text, URLs and emails, MD5/SHA-1/SHA-256; reserved-range `classifyIp`; last-dot `defang`; case-insensitive dedupe; IPs/Domains/Hashes grouping; 5 MiB input cap), generated IANA TLD snapshot `src/tlds.js` with `scripts/update_tlds.mjs [--check]`, grouped IOC list with type chips and private/reserved markers, 500-row paging with "Show N more" (ADR-0011), Raw/Defanged in place, Copy all with an `execCommand` fallback and a status line, `samples/NXI_mixed-sample.txt`, `tests/extract.test.mjs`. Matching rules recorded in ADR-0012.
- App shell (Phase 02): `index.html` three-pane layout with CSP, dark/light themes, Live lookups / Sounds / Theme toggles persisted in `localStorage`, Raw/Defanged toggle, script stubs in load order, `scripts/check.mjs` policy gates, `scripts/contrast.mjs` WCAG check, `node:vm` test helper and shell tests; CI now runs tests and gates. ADR-0010 accepted.
- Repository foundation (Phase 01): MIT licence, NOTICE, THIRD_PARTY_NOTICES, README stub, SECURITY, CONTRIBUTING, CODE_OF_CONDUCT, .editorconfig, .gitignore, CI (SHA-pinned actions, checksum-verified gitleaks binary), issue and PR templates, Dependabot for GitHub Actions, architecture skeleton.
