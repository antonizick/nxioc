# NXI Phase 08: Release 1.0.0

**Model:** Sonnet 5.5 (`/model claude-sonnet-5-5`) · **Depends on:** 03a, 06a, 06b, 07, 07a · **Branch:** `phase-08-release` · **Gate:** review

## Read first
`CLAUDE.md`, `prompts/NXI_shared-instructions.md`, the spec §4 (Amendments) and its owner questions, the plan's Definition of done and Owner questions (question 8 is still **open**: ask Nick before anything public), every Phase Log entry, `docs/NXI_QA.md`.

## Goal
A tagged, documented 1.0.0 that Nick can hand to colleagues as a folder or zip, with a final report that tells the story of the build honestly.

## Tasks
1. **Owner question 8:** ask Nick whether the repo should become public. Default: it stays **private**. Do not change visibility or publish a GitHub release without his explicit in-session yes (in hands-off mode: block-with-question).
2. **Version:** add `const VERSION = '1.0.0'` in `src/app.js`, shown in the page footer; `CHANGELOG.md`: move `[Unreleased]` to `## [1.0.0] - <timestamp from date>` with Added, Security and Known limitations sections; add compare links if a remote exists.
3. **Distributable:** `scripts/package.mjs` (Node built-ins only) writes a deterministic `dist/nxioc-1.0.0.zip` with `index.html`, `src/`, `README.md`, `LICENSE`, `NOTICE`, `THIRD_PARTY_NOTICES.md` and `samples/`, using fixed mtimes and sorted entries; it prints the SHA-256. `dist/` is git-ignored. Unzip it to a temp folder, double-click `index.html` there, and confirm it works.
4. **Final report** `docs/NXI_FINAL-REPORT.md`: what was built; live vs link-out summary; deviations from the brief and their ADRs (hash CORS, MD5/SHA-1 links, CSP); verification evidence (link to `docs/NXI_QA.md`); known limitations; test counts; a **`## Timeline`** section containing only the generator's start and end marker lines (the same two lines as in the plan). Run `python3 scripts/phase_timeline.py --write --vault-note "/home/nick/Documents/02 Projects/NXI Implementation Plan.md"` on `main` after the merge to fill it. Never draw a chart by hand.
5. **Definition of done:** tick every checkbox in the plan with a one-line evidence note, or explain why not.
6. **Tag:** `git tag -a v1.0.0 -m "NXIOC Extractor 1.0.0"` on the merged `main` commit and push the tag (a tag is not a GitHub release; a GitHub release needs Nick's yes).
7. **Vault:** set the vault note's `status: complete` (if every phase is ✅), and add the final log line.

## Out of scope
Any new feature or fix beyond release mechanics (raise `/phase-add` instead).

## Tests
`node --test tests/`, `node scripts/check.mjs`, `node scripts/package.mjs` twice gives the same SHA-256, and the unzipped app works from `file://`.

## Acceptance criteria
- `v1.0.0` tag pushed; CHANGELOG released with a timestamp; reproducible zip verified.
- Final report present with the generated timeline filled in.
- Repo visibility unchanged unless Nick explicitly said otherwise in this session.

## Phase-specific docs
CHANGELOG, README (version and download), `docs/NXI_FINAL-REPORT.md`, plan Definition of done, vault note. Then the standard close-out checklist.

## Phase 07 note (2026-12-15 18:54 CST)
- Deviations for the final report: ADR-0002 (CIRCL CORS, observed), ADR-0008 (MD5/SHA-1 VT links, **Accepted**: VT redirects them to the SHA-256 report), ADR-0010 (CSP, enforcement re-verified) and **ADR-0021** (card clipping, response cap, memo stops wrapping above 256 KiB; spec §4.11). Evidence: `docs/NXI_QA.md`, `docs/NXI_THREAT_MODEL.md`.
- Release-zip check: `node scripts/qa_browser.mjs chromium static --root <unzipped folder>` (and `brave`) opens the unzipped `index.html` over `file://` headlessly and reports requests, console and the CSP probe; the double-click check by hand still applies. The harness lives in `scripts/`, which is not in the zip.
- Changelog `[Unreleased]` already has a **Security** section (Phase 07); keep it when moving to `[1.0.0]`.
- Deferred follow-ups to list under Known limitations or future work in the final report: screen-reader pass (none installed), GitHub private vulnerability reporting (a repo setting for Nick), "Clear selection" / "clear all added" controls and Add on Nameservers/MX (out of scope, ADR-0019/0020), paging reset after a re-render (ADR-0011 behaviour), bare `evil.zip` in prose (ADR-0012).

## Phase 07a note (planned 2026-12-15 19:16 CST)
- Phase 07a adds **CIDR blocks** as an IOC type (ADR-0022): include it in the final report's "what was built" and deviations (VirusTotal has no page for ranges, so CIDR cards have no VT button unless 07a found one; the Definition of done's VT line carries that exception). The sample gains `198.51.100.0/24`, so the golden list is 26 IOCs.
- *(Phase 07a outcome, recorded at its close-out.)* No VirusTotal page exists for a range, so CIDR cards never have a VT button; IPinfo has range reports only for IPv4 `/8`, `/16` and `/24`, so only those get an IPinfo button and every other range (all IPv6) has no launch button (spec §4.12 H6, ADR-0022 addendum, `docs/NXI_QA.md` §11). Tests: 112 at the end of 07a (`tests/cidr.test.mjs` added). `scripts/qa_browser.mjs` has a `cidr` scenario for re-checking before release.

