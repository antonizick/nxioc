# Changelog

All notable changes to this project are documented here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning: [SemVer](https://semver.org/). Release headings carry a timestamp (`YYYY-MM-DD HH:MM TZ`).

## [Unreleased]

### Added
- App shell (Phase 02): `index.html` three-pane layout with CSP, dark/light themes, Live lookups / Sounds / Theme toggles persisted in `localStorage`, Raw/Defanged toggle, script stubs in load order, `scripts/check.mjs` policy gates, `scripts/contrast.mjs` WCAG check, `node:vm` test helper and shell tests; CI now runs tests and gates. ADR-0010 accepted.
- Repository foundation (Phase 01): MIT licence, NOTICE, THIRD_PARTY_NOTICES, README stub, SECURITY, CONTRIBUTING, CODE_OF_CONDUCT, .editorconfig, .gitignore, CI (SHA-pinned actions, checksum-verified gitleaks binary), issue and PR templates, Dependabot for GitHub Actions, architecture skeleton.
