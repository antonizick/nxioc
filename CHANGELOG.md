# Changelog

All notable changes to this project are documented here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning: [SemVer](https://semver.org/). Release headings carry a timestamp (`YYYY-MM-DD HH:MM TZ`).

## [Unreleased]

### Fixed
- CI (found in Phase 03): runs `node --test tests/*.test.mjs` (Node 22 does not accept a directory there); the 2 MiB performance test uses a looser budget under `CI`.

### Changed
- Branding and theme (Phase 03a): the product is now **NXIOC Extractor**. The look mirrors the Nx-Bookmarks page (light/dark palettes, glass header with an accent glow line, panels, accent buttons with hover lift, icon toggles for Sounds and Theme, list fade-in) and replaces the sketch's charcoal/green/orange palette (spec §4.6, ADR-0013). `scripts/contrast.mjs` checks the new variables (all AA). The three buttons use class `btn-action`.
- IOC pane (Phase 03): `#iocs` is no longer an `aria-live` region; a separate `#status` line announces counts and copy results. The IOC pane scrolls internally instead of growing the page. `scripts/contrast.mjs` also checks text on the hovered-row background.

### Added
- Animated canvas background `src/fx.js` (Phase 03a): grid, drifting linked particles, pointer halo, scan line; off under reduced motion, paused in hidden tabs.
- Extraction core and IOC list (Phase 03): pure `NXI.extract` (refanging of `[.]` `(.)` `{.}` `[dot]` `(dot)` `[:]` `[at]` `[@]` `hxxp(s)`; IPv4, strict IPv6, TLD-checked domains from text, URLs and emails, MD5/SHA-1/SHA-256; reserved-range `classifyIp`; last-dot `defang`; case-insensitive dedupe; IPs/Domains/Hashes grouping; 5 MiB input cap), generated IANA TLD snapshot `src/tlds.js` with `scripts/update_tlds.mjs [--check]`, grouped IOC list with type chips and private/reserved markers, 500-row paging with "Show N more" (ADR-0011), Raw/Defanged in place, Copy all with an `execCommand` fallback and a status line, `samples/NXI_mixed-sample.txt`, `tests/extract.test.mjs`. Matching rules recorded in ADR-0012.
- App shell (Phase 02): `index.html` three-pane layout with CSP, dark/light themes, Live lookups / Sounds / Theme toggles persisted in `localStorage`, Raw/Defanged toggle, script stubs in load order, `scripts/check.mjs` policy gates, `scripts/contrast.mjs` WCAG check, `node:vm` test helper and shell tests; CI now runs tests and gates. ADR-0010 accepted.
- Repository foundation (Phase 01): MIT licence, NOTICE, THIRD_PARTY_NOTICES, README stub, SECURITY, CONTRIBUTING, CODE_OF_CONDUCT, .editorconfig, .gitignore, CI (SHA-pinned actions, checksum-verified gitleaks binary), issue and PR templates, Dependabot for GitHub Actions, architecture skeleton.
