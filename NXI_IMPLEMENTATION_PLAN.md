# NXI: NXIOC Extractor Implementation Plan

**Spec:** [`docs/NXI_SPECIFICATION.md`](docs/NXI_SPECIFICATION.md). **Decisions:** [`docs/NXI_DECISIONS.md`](docs/NXI_DECISIONS.md). **Agent rules:** [`CLAUDE.md`](CLAUDE.md). **Shared phase instructions:** [`prompts/NXI_shared-instructions.md`](prompts/NXI_shared-instructions.md)
**Last updated:** 2026-12-15 14:23 CST (Phase 05 close-out)

> ⚠️ **Mandatory:** every agent that works on this project keeps this file accurate. **Before doing any other work, set your phase to `🔄 In progress` and commit that change to `main`** (claim protocol: `prompts/NXI_shared-instructions.md` §1a). Other agents read this table from `main`. At the end, set it to `✅ Complete` or `⛔ Blocked` and add a Phase Log entry. See `CLAUDE.md`.

## How to run a phase
Open Claude Code in `/home/nick/Work/nxioc` and type one of:
- `/phase`: run the next eligible phase. It checks dependencies, tells you if you're on the wrong model, resumes an `In progress` phase, and asks about any open questions it needs.
- `/phase NN`: run a specific phase.
- `/phase status`: show progress and what's next, without doing any work.
- `/phase-add [after NN] <request or file>`: plan a new lettered phase (`07a`) from a change request. No product work, no claim.

**Optional hands-off runs (PhaseHypervisor):** `phx preflight /home/nick/Work/nxioc` asks the foreseeable questions once, then `phx run /home/nick/Work/nxioc` runs the remaining phases unattended through `/phase NN --auto`, honouring the Gate column. Manual `/phase` stays the standard way; you can switch between the two at any phase boundary, and `/phase` stops if a `phx` supervisor is running this plan.

The agent merges a completed phase into `main` and pushes it without asking (Nick's standing git authority); review its close-out summary.

Each phase is claimed by a `chore(plan): start phase NN` commit on `main` and runs in its own worktree, `../nxioc-phase-NN`, so parallel sessions never share a checkout. `/phase status` flags any branch or worktree whose row is not `🔄 In progress`.

**Parallelism:** two pairs can run side by side. **Phase 03 (extraction) and Phase 04 (lookup engine)** both start once Phase 02 is complete: 02 places every script tag and stub, 03 owns `extract.js`/`tlds.js`/list rendering, and 04 owns `lookup.js`/`links.js`. **Phase 06 (README) can run alongside Phase 05 (card)** once 04 is complete: 06 touches no file under `src/` or `index.html`. Phase 05 waits for 03 and 04; Phase 07 waits for 05 and 06.

**Gate column** (read only by PhaseHypervisor; manual `/phase` ignores it): `auto` = may run unattended; `review` = pause for Nick after it; `owner` = Nick starts it. Empty means `auto`.

**Status values:** ⬜ Not started · 🔄 In progress · ⛔ Blocked · ✅ Complete. Always write the icon **and** the word.

## Phases

| Phase | Phase Name | Phase Purpose | AI Model to Use | Depends on | Status | Prompt to Initiate This Phase | Gate |
|---|---|---|---|---|---|---|---|
| 00 | Planning & spec refinement | Review source docs, resolve decisions, write the spec, plan and prompts | Opus 5.5 (`/model claude-opus-5-5`) | none | ✅ Complete | n/a (planning session) | owner |
| 01 | Repository foundation & governance | MIT licence, governance files, CI with SHA-pinned actions + gitleaks, docs skeleton, private GitHub repo | Sonnet 5.5 (`/model claude-sonnet-5-5`) | 00 | ✅ Complete | [prompts/NXI_phase-01-repo-foundation.md](prompts/NXI_phase-01-repo-foundation.md) | auto |
| 02 | App shell, themes & quality gates | `index.html` three-pane layout per sketch, CSP, all script stubs in load order, themes/toggles/prefs, `scripts/check.mjs`, `node:vm` test helpers; CSP verified over `file://` | Sonnet 5.5 (`/model claude-sonnet-5-5`) | 01 | ✅ Complete | [prompts/NXI_phase-02-app-shell.md](prompts/NXI_phase-02-app-shell.md) | auto |
| 03 | Extraction core & IOC list | Pure `extract.js` (refang, IPv4/IPv6/domain/hash, reserved ranges, defang), IANA TLD snapshot, grouped list, Raw/Defanged/Copy all, 2 MB perf, sample file | Opus 5.5 (`/model claude-opus-5-5`) | 02 | ✅ Complete | [prompts/NXI_phase-03-extraction-core.md](prompts/NXI_phase-03-extraction-core.md) | auto |
| 03a | NXIOC branding & Nx theme | Rename to NXIOC Extractor across docs and UI; mirror Nx-Bookmarks palette, glass header, hover motion and canvas background (ADR-0013) | Opus 5.5 (`/model claude-opus-5-5`) | 03 | ✅ Complete | [prompts/NXI_phase-03a-nxioc-brand-theme.md](prompts/NXI_phase-03a-nxioc-brand-theme.md) | review |
| 04 | Keyless lookup engine & launch links | Captured fixtures, sequential queue + session cache + timeouts, silent failure, normalisers, domain→IP chain, indicators rule, VT/IPinfo link builders | Opus 5.5 (`/model claude-opus-5-5`) | 02 | ✅ Complete | [prompts/NXI_phase-04-lookup-engine.md](prompts/NXI_phase-04-lookup-engine.md) | auto |
| 05 | Popover card UI | Click-to-open card: header + indicators strip, progressive sections with skeletons/unavailable states, neutral VT block, brand launch buttons, positioning/dismissal/a11y, motion, audio blips | Opus 5.5 (`/model claude-opus-5-5`) | 03, 03a, 04 | ✅ Complete | [prompts/NXI_phase-05-popover-card.md](prompts/NXI_phase-05-popover-card.md) | review |
| 06 | README, usage & limitations | README with live vs link-out table, known limitations (ipinfo rate limit, hash CORS), privacy/opsec, user guide, verified third-party notices | Sonnet 5.5 (`/model claude-sonnet-5-5`) | 04 | ✅ Complete | [prompts/NXI_phase-06-readme-docs.md](prompts/NXI_phase-06-readme-docs.md) | auto |
| 07 | Hardening, security review & browser QA | Chromium + Brave matrix via DevTools Network, launch-link verification per type, threat model + hostile-input tests, perf, a11y, licence audit, close follow-ups | Opus 5.5 (`/model claude-opus-5-5`) | 05, 06 | ⬜ Not started | [prompts/NXI_phase-07-hardening-qa.md](prompts/NXI_phase-07-hardening-qa.md) | review |
| 08 | Release 1.0.0 | Version, changelog release, reproducible zip, final report with generated timeline, `v1.0.0` tag; visibility per Nick | Sonnet 5.5 (`/model claude-sonnet-5-5`) | 03a, 07 | ⬜ Not started | [prompts/NXI_phase-08-release.md](prompts/NXI_phase-08-release.md) | review |

## Timeline
Generated by `scripts/phase_timeline.py` from the Phase Log and git; refreshed on `main` at every close-out, block, resume and `/phase-add`. Do not edit between the markers.

<!-- phase-timeline:start (generated by scripts/phase_timeline.py; do not edit) -->
![NXI timeline](docs/NXI_TIMELINE.svg)

*Generated from the Phase Log Timeline bullets and git, as of 2026-12-15 14:49 CST. ≈ marks a time inferred from git or a heading. Idle gaps over 60 min start a new chart below and are collapsed in the image. Regenerate with `python3 scripts/phase_timeline.py --write`; do not edit by hand.*

```mermaid
gantt
    title NXI session 1, 2026-12-15 06:24 to 07:23 CST
    dateFormat YYYY-MM-DD HH:mm
    axisFormat %H:%M
    section Planning
    Planning & spec refinement :done, p00, 2026-12-15 06:24, 2026-12-15 06:43
    section Phases
    01 Repository foundation & governance :done, p01s1, 2026-12-15 06:58, 2026-12-15 06:59
    02 App shell, themes & quality gates :done, p02s1, 2026-12-15 07:20, 2026-12-15 07:23
```

```mermaid
gantt
    title NXI session 2, 2026-12-15 12:22 to 14:49 CST
    dateFormat YYYY-MM-DD HH:mm
    axisFormat %H:%M
    section Phases
    03 Extraction core & IOC list :done, p03s2, 2026-12-15 12:22, 2026-12-15 12:35
    03a NXIOC branding & Nx theme :done, p03as2, 2026-12-15 13:29, 2026-12-15 13:37
    04 Keyless lookup engine & launch links :done, p04s2, 2026-12-15 13:51, 2026-12-15 14:05
    05 Popover card UI :done, p05s2, 2026-12-15 14:07, 2026-12-15 14:23
    06 README, usage & limitations :done, p06s2, 2026-12-15 14:45, 2026-12-15 14:49
```

| Phase | Name | Started | Finished | Merged | Active | Blocked | Claim |
|---|---|---|---|---|---:|---:|---|
| 00 | Planning & spec refinement | 2026-12-15 06:24 CST | 06:43 |  | 19 m |  | n/a |
| 01 | Repository foundation & governance | 2026-12-15 06:58 CST | 06:59 | 06:59 | 1 m |  | `37b3206` |
| 02 | App shell, themes & quality gates | 2026-12-15 07:20 CST | 07:23 | 07:23 | 3 m |  | `37ea067` |
| 03 | Extraction core & IOC list | 2026-12-15 12:22 CST | 12:35 | 12:35 | 13 m |  | `9443011` |
| 03a | NXIOC branding & Nx theme | 2026-12-15 13:29 CST | 13:37 | 13:37 | 8 m |  | `8408b34` |
| 04 | Keyless lookup engine & launch links | 2026-12-15 13:51 CST | 14:05 | 14:05 | 14 m |  | `beb904c` |
| 05 | Popover card UI | 2026-12-15 14:07 CST | 14:23 | 14:23 | 16 m |  | `428c04b` |
| 06 | README, usage & limitations | 2026-12-15 14:45 CST | 14:49 | 14:49 | 4 m |  | `928a810` |

**Totals:** elapsed 8 h 25 m (first recorded start to 2026-12-15 14:49 CST) · active phase time 59 m (sum over phases) · blocked or paused 0 m · idle 4 h 59 m in 1 gap(s) over 60 min.

**Not started:** 07, 08.
<!-- phase-timeline:end -->

### Model rationale
- **Opus 5.5** for the phases where subtle correctness decides quality: **03** (the parsing grammar for IPv4/IPv6/domains/hashes, refanging, boundary cases, a performance budget on multi-MB input), **04** (async queue, cancellation, timeouts, cache state, defensive parsing of heterogeneous RDAP JSON, and the "never invent data" rule), **05** (complex interactive UI: progressive rendering, positioning and clamping, focus management, dismissal edge cases), and **07** (security review, threat model, real-browser verification).
- **Sonnet 5.5** for well-specified scaffolding and writing: **01** (governance), **02** (layout, CSS themes, a lint script), **06** (docs), **08** (release mechanics).
- Planning (00) ran on Opus 5.5.

### Dependency graph
```
00 ─► 01 ─► 02 ─┬─► 03 ─► 03a ────┐
                └─► 04 ─┬─────────┴─► 05 ─┐
                        └─► 06 ───────────┴─► 07 ─► 08
```

### Definition of done (checked in the final phase)
- [ ] Double-clicking `index.html` works in Chromium and Brave with zero runtime dependencies, no build and no API keys.
- [ ] Pasting text fills the IOC pane (IPs, domains, hashes) live; Raw/Defanged/Copy all work; no network request during extraction.
- [ ] Left-click opens the popover; requests are sequential, cached per IOC per session, only on click; failures are silent and sections show "unavailable from keyless source".
- [ ] Every source in spec §2.1 is wired; DevTools Network evidence for each in `docs/NXI_QA.md`.
- [ ] Every card ends with VT (all types) and IPinfo (IPs) launch buttons in brand colours, `target="_blank" rel="noopener noreferrer"`; URLs verified per IOC type.
- [ ] The reputation block is neutral; the indicators strip is derived only from real signals and labelled "Indicators"; no invented scores anywhere.
- [ ] Dark/light themes, audio blips (default off), subtle motion with reduced-motion support, click-off/Esc/scroll dismiss, edge clamping and cursor offset all verified.
- [ ] Live lookups toggle and third-party notice present (ADR-0005).
- [ ] README: live vs link-out table, known limitations including keyless ipinfo rate limiting and hashlookup CORS.
- [ ] `node --test tests/` and `node scripts/check.mjs` green in CI; threat model and hostile-input tests done.
- [ ] Private GitHub repo, MIT licence, governance files complete; `v1.0.0` tagged.

## Owner questions
| # | Question | Status / proposed default | Needed by |
|---|---|---|---|
| 1 | Project prefix | Decided 2026-12-15 06:38 CST: `NXI` (ADR-0001) | Phase 00 |
| 2 | Hash lookups vs CIRCL's restrictive CORS | Decided 2026-12-15 06:38 CST: try, then degrade silently; no proxy (ADR-0002) | Phase 04 |
| 3 | What the three orange buttons do | Decided 2026-12-15 06:38 CST: Raw / Defanged / Copy all (ADR-0003) | Phase 03 |
| 4 | Repo hosting and licence | Decided 2026-12-15 06:38 CST: private GitHub, MIT (ADR-0004) | Phase 01 |
| 5 | Opsec of live lookups | Decided 2026-12-15 06:38 CST: notice plus "Live lookups" toggle, default ON (ADR-0005) | Phase 02 |
| 6 | Browser QA targets | Decided 2026-12-15 06:38 CST: Chromium and Brave (ADR-0006) | Phase 07 |
| 7 | How the app is opened | Decided 2026-12-15 06:38 CST: `file://` with classic scripts (ADR-0007) | Phase 02 |
| 8 | Make the repo public at release? | Open. Proposed default: keep it private | Phase 08 |

## Phase Log
Newest entries at the bottom. Format: `### YYYY-MM-DD HH:MM TZ: Phase NN: <title> (<status>)` (timestamp from `date '+%Y-%m-%d %H:%M %Z'`, never a bare date). **The first bullet is always the Timeline:** `- **Timeline:** started <TS> (claim commit <hash>) · finished <TS> · merged <TS | not merged yet>` (add ` · blocked <TS> to <TS>` per `⛔` interval; *started* is the claim commit's time). Then bullets: built, deviations, follow-ups, tests.

### 2026-12-15 06:43 CST: Phase 00: Planning & spec refinement (✅ Complete)
- **Timeline:** started 2026-12-15 06:24 CST · finished 2026-12-15 06:43 CST
- **Sources:** Nick's `/phased-project` brief (keyless revision of "/ioc-extractor") and the layout sketch, saved as `docs/NXI_source-sketch.png`. No earlier `ioc-extractor` code existed on disk or as a claude.ai artifact, so this is a greenfield build: the sketch defines the base app and the brief defines its enrichment. Related vault material: the daily IoC Harvest notes (their defang convention `1.2.3[.]4` matches the sketch's last-dot rule).
- **Environment checked:** Node v26.8.1, Python 3.14.8, gh 2.103.2; Chromium, Brave and Edge installed; no Firefox.
- **Key finding (curl CORS probe):** every endpoint sends `Access-Control-Allow-Origin: *` (including for `Origin: null`) **except CIRCL hashlookup**, which answers `https://hashlookup.circl.lu` for every origin, so browser hash lookups will almost certainly fail. Decision: try, then degrade (ADR-0002). InternetDB returns 200 for private IPs, so reserved addresses skip lookups (R6).
- **Decisions:** A1–A7 / ADR-0001…0007 (prefix, hash CORS, buttons, repo and MIT, opsec toggle, browsers, `file://` delivery). Proposed for verification: ADR-0008 (VT MD5/SHA-1 links, Phase 07), ADR-0010 (CSP over `file://`, Phase 02). ADR-0009 drops `.dockerignore`.
- **Refinements:** R1–R18 (defang rule, refanging, IOC grammar, reserved ranges, queue/cache/failure semantics, domain→IP chain, location honesty, indicators rule, CSP, popover behaviour, motion/audio, themes); security baseline S1–S6.
- **Open question:** #8 (public at release), needed by Phase 08.

### 2026-12-15 06:59 CST: Phase 01: Repository foundation & governance (✅ Complete)
- **Timeline:** started 2026-12-15 06:58 CST (claim commit 37b3206) · finished 2026-12-15 06:59 CST · merged 2026-12-15 06:59 CST
- **Built:** `LICENSE` (MIT, Nick Antonizick), `NOTICE`, `THIRD_PARTY_NOTICES.md` (services as links to verify in Phase 06), README stub, `SECURITY.md` (S1–S6 summary), `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md` (Contributor Covenant 2.1 by reference with summary), `CHANGELOG.md`, `.editorconfig`, `.gitignore`, `.github/` (CI, issue and PR templates, Dependabot for actions), `docs/NXI_ARCHITECTURE.md` skeleton. Private repo `antonizick/nxioc` created and `main` pushed.
- **CI:** `actions/checkout` v7.0.1 (`3d3c42e5…`), `actions/setup-node` v7.2.0 (`8fccf151…`, Node 22), gitleaks binary v8.30.1 (checksum in the workflow); SHAs resolved with `gh api`. Test and check steps skip until Phase 02 creates them.
- **Verification:** local `gitleaks detect` over history: no leaks. Repo visibility `PRIVATE`. The only `{{` in the repo besides the generator is the GitHub Actions `${{ secrets.GITHUB_TOKEN }}` expression.
- **Deviations:** the gitleaks job uses the gitleaks 8.30.1 release binary with a SHA-256 check instead of `gitleaks-action`, because the action scans `<root>^..HEAD` and fails on this repo's root commit (first CI run failed, fix `82e24e0` passed). The Contributor Covenant text is incorporated by reference with a short summary rather than copied verbatim.
- **Follow-ups:** Phase 06 verifies the notice links; consider enabling GitHub private vulnerability reporting in repo settings (not done: a repo setting, not code).
- **Tests:** no test code yet (Phase 02).

### 2026-12-15 07:23 CST: Phase 02: App shell, themes & quality gates (✅ Complete)
- **Timeline:** started 2026-12-15 07:20 CST (claim commit 37ea067) · finished 2026-12-15 07:23 CST · merged 2026-12-15 07:23 CST
- **Model:** n/a (manual session; ran as Sonnet 5.5, as listed)
- **Built:** `index.html` (CSP per R18, third-party notice, Live lookups / Sounds / Theme toggles, memo, IOC pane, Raw / Defanged / Copy all, hidden `#card-root`, seven deferred scripts in order); `src/styles.css` (dark/light variables, grid collapsing under 900 px, focus rings, reduced-motion block, placeholder classes); stubs for `tlds extract links lookup card audio`; `src/app.js` shell (theme, prefs under `nxi.theme|sound|live`, Raw/Defanged state, 150 ms debounced memo listener writing `data-count`); `scripts/check.mjs`; `scripts/contrast.mjs` (extra, also in CI); `tests/helpers.mjs`, `tests/shell.test.mjs`; CI now runs tests, gates and contrast without the skip guards.
- **Verification:** `node --test tests/` 5/5 pass; `node scripts/check.mjs` 7/7 pass (139 lines of `src/*.js`). Negative tests: adding `document.body.innerHTML = text` to `extract.js` gave `FAIL forbidden APIs absent / src/extract.js:7 innerHTML` (exit 1); adding `fetch(` to `card.js` gave `FAIL fetch( only in src/lookup.js / src/card.js:6 fetch(` (exit 1); both reverted. Contrast: every pair passes AA (lowest 6.16:1 light button, 6.65:1 dark toggle-on). Browser check over `file://` in Chromium and Brave (headless, driven over the DevTools protocol): zero console/log/exception entries, all scripts loaded, dark by default, the three toggles and Raw/Defanged work, preferences persisted across reload in both. ADR-0010 Accepted.
- **Deviations:** the Claude in Chrome extension refuses `file://` URLs, so the browser check used headless `chromium` and `brave` over the DevTools protocol (not a headed visual check; a screenshot at the 900 px breakpoint was reviewed for Chromium, none stored under `docs/`). The wide-screen three-column layout was verified only by computed grid style, not visually. Raw/Defanged is a state toggle only; Copy all has no handler until Phase 03.
- **Follow-ups:** Phase 07 should do a headed visual pass of the three-column layout in both browsers; Phase 03 wires Copy all and list rendering and may use `NXI.display.mode`.
- **Tests:** 5 tests (node:test), 7 policy gates, 1 contrast script.

### 2026-12-15 12:35 CST: Phase 03: Extraction core & IOC list (✅ Complete)
- **Timeline:** started 2026-12-15 12:22 CST (claim commit 9443011) · finished 2026-12-15 12:35 CST · merged 2026-12-15 12:35 CST
- **Model:** n/a (manual session; ran as Opus 5.5 `claude-opus-5-5`, as listed)
- **Built:** `scripts/update_tlds.mjs` (`--check` exits 1 when stale) and the generated `src/tlds.js` (IANA version 2026121500, 1,435 TLDs); pure `src/extract.js` → `NXI.extract` (`refang`, `extract`, `classifyIp`, `defang`, `format`, `isIPv4`, `isIPv6`, `isDomain`, `hashType`, `MAX_INPUT`); IOC list in `src/app.js` (grouped headings with counts, focusable rows with type chips and private/reserved markers, 500-row paging with "Show N more", Raw/Defanged in place, Copy all with `execCommand` fallback, `#status` live region, `NXI.display.onChange`); `samples/NXI_mixed-sample.txt` (60 lines); `tests/extract.test.mjs`; styles for the list. ADR-0011 (paging) and ADR-0012 (matching rules) added.
- **Performance (R7):** Node v26.8.1, generated 2 MiB mixed text, median of 5: **97 ms** (first version 227 ms; profiling showed per-token work on plain words, an `[0-9a-f]{32,}` scan and regex match objects; replaced by a char-code scanner that only examines tokens containing `.`/`:` or ≥ 32 chars, hash checks inside the same pass, and a `split/join` fast path for `[.]`). Pathological 2 MiB inputs 25–125 ms (2 MiB of `[.]` went from 407 ms to 32 ms). In the browser (2 MiB, about 27,000 IOCs): long tasks 109–156 ms in Chromium and 124–147 ms in Brave, under the 300 ms bar; in-page `extract()` repeated 5× gave 103–163 ms after a 255–382 ms first (cold JIT) run.
- **Verification (acceptance criteria):** headless Chromium 155.0.8059.84 and Brave (Chrome/156.0.8078.48) over `file://`, driven over the DevTools protocol: pasting the sample gives exactly the golden list (24 rows: IP addresses (15), Domains (6), Hashes (3); 11 reserved markers); Defanged shows `198.51.100[.]7`, `2001:4860:4860:[:]8888`, `evil.example[.]net`; Copy all → status "Copied 24 IOCs (defanged)" and `navigator.clipboard.readText()` returned the same 24 lines; with `navigator.clipboard` removed the `execCommand` fallback reported "Copied 24 IOCs (raw)"; 1,200 IPs → 500 rows, "Show 500 more (700 hidden)", then 1,000 rows with focus on the first new row; **zero network requests** after page load while pasting, toggling, copying and paging (Network domain), zero console/log/exception entries. Screenshot reviewed (list scrolls inside the pane after a fix; see deviations).
- **Deviations:** (1) Claude in Chrome refuses `file://`, so as in Phase 02 the check used headless browsers over CDP, not the DevTools panels by hand; "long task" numbers come from a `PerformanceObserver`, not the Performance panel. (2) Matching rules beyond the spec grammar, all in ADR-0012: file-extension TLDs (`readme.md` is a real `.md` TLD) need defang/URL/email context; hashes need alphanumeric boundaries and are never all-digit; `_` is a token character; letters of space-separated alphabets next to a token suppress it; IPv4 ranges yield both ends; extra reserved ranges; IPv6 dedupe on the expanded form; `{dot}` and `[://]` refanged too. (3) `#iocs` lost `aria-live` in favour of a `#status` line, and the IOC pane now scrolls internally (`.ioc-pane` max-height) instead of growing the page. (4) `classifyIp('::')` returns "unspecified" although extraction ignores a bare `::` (spec R4). (5) The IANA TLD list's licence: IANA's CC0 statement covers its Protocol Registries and does not name the root-zone file; recorded as such in THIRD_PARTY_NOTICES for Phase 07's licence audit.
- **Follow-ups:** Phase 04 adds a Tor exit address to the sample and the golden test once its InternetDB fixture confirms the `tor` tag (note added to its prompt). Phase 05 wiring notes (row selectors, `NXI.display.onChange`, `#status`) added to its prompt. Phase 07: headed visual pass of the list in both themes; confirm the IANA licence entry; refresh `src/tlds.js` before release. Possible later improvement: a bare `evil.zip` in prose is missed by design (ADR-0012 #1).
- **CI fix after merge:** CI had failed on every push since Phase 02 because Node 22 (the CI version) does not accept a directory in `node --test tests/` (`Cannot find module …/tests`); Node 26 locally does. The workflow now runs `node --test tests/*.test.mjs`, and the 2 MiB performance test uses a 750 ms budget when `CI` is set (250 ms on the reference machine, per R7).
- **Tests:** `node --test tests/` 22/22 pass (shell 6, extract 16: 97 table cases, 50 `classifyIp` cases, golden sample, cap, hostile inputs, 1,000-iteration fuzz, 2 MiB budget, both clipboard paths); `node scripts/check.mjs` 7/7; `node scripts/contrast.mjs` 24/24 (adds text on the hovered-row background); `node scripts/update_tlds.mjs --check` ok (manual, network).

### 2026-12-15 13:29 CST: Phase 03a: NXIOC branding & Nx theme (planned, ⬜ Not started)
- **Request:** Nick, after trying Phase 03: rebrand to "NXIOC Extractor" in all repo docs and the UI, and mirror the theme, feel and subtle animations of his Nx-Bookmarks page (`/home/nick/Documents/03 Areas/bookmarks-site/`).
- **Placement:** after 03 (it restyles 03's list); can run alongside 04 (no shared files). Rewired: 05 now depends on 03a (the card must use the new theme), 08 on 03a (release rule).
- **Model:** Opus 5.5: canvas animation, contrast rework and a spec amendment; the CSS/copy part alone would suit Sonnet 5.5.
- **Decision:** ADR-0013 (name, and the Nx look supersedes the sketch palette of R17 and the "orange" of A3). Gate `review`: Nick checks the look side by side.

### 2026-12-15 13:37 CST: Phase 03a: NXIOC branding & Nx theme (✅ Complete)
- **Timeline:** started 2026-12-15 13:29 CST (claim commit 8408b34) · finished 2026-12-15 13:37 CST · merged 2026-12-15 13:37 CST
- **Model:** n/a (manual session; ran as Opus 5.5 `claude-opus-5-5`, as listed)
- **Built:** rebrand to **NXIOC Extractor** (page title and header, README, NOTICE, CLAUDE.md, plan and spec titles, `/phase` and `/phase-add` descriptions, release tag message, sample header; verbatim source quotes and history left as they were). `src/styles.css` rewritten on the Nx-Bookmarks variables and components (glass header with accent line and dark glow, panels, `.btn-action` buttons with hover lift, accent-soft rows and pills, list fade-in); `src/fx.js` → `NXI.fx` canvas background ported from the reference `fx.js` (pauses when hidden, live reduced-motion stop); `<canvas id="bg-fx">`; icon toggles ♪/✕ and ◐ with state in `aria-label`/`aria-pressed`; `scripts/check.mjs` order adds `fx`; `scripts/contrast.mjs` reworked (20 pairs, all AA); spec §4.6 amendment B1–B5; ADR-0013; notices, architecture, changelog; Phase 05 and 07 prompt notes.
- **Verification:** headless Chromium 155.0.8059.84 and Brave (Chrome/156.0.8078.48) over `file://`: golden list unchanged (24 rows, 15/6/3), Defanged `198.51.100[.]7`, clipboard read-back 24 lines, `execCommand` fallback ok, paging ok, canvas running, reduced-motion emulation stops and hides it, zero network requests and zero console entries. Screenshots of both themes compared side by side with the Nx-Bookmarks page in the same browser.
- **Deviations:** (1) Three reference colours were nudged for AA text contrast (light muted `#6b7690`→`#5d6882`, light accent `#3b6cf6`→`#3563e9`, dark muted `#8a94ad`→`#959fb8`); the canvas keeps the originals. (2) Panes are solid panels (like the reference's content cards), not glass; glass is on the header only. Solid vs glass made no measurable performance difference. (3) Sounds stay off by default (R16); only the reference voices were handed to Phase 05.
- **Correction to Phase 03's performance note:** Phase 03's "long tasks 109–156 ms" missed the browser's rendering of the 2 MiB memo text, because headless Chromium skipped rendering while nothing animated. With frames forced (this phase's canvas, or an empty rAF loop on Phase 03's code) a 2 MiB paste gives one 380–770 ms task plus the 127–156 ms extraction. The extra task is the textarea itself, not `fx.js` (same with fx stopped and frames forced). Noted in ADR-0011 and the architecture doc; mitigation is a Phase 07 task (prompt updated).
- **Follow-ups:** Phase 07: textarea rendering cost (above); headed visual check of the theme in both browsers. Phase 05: card styling and sound voices per §4.6.
- **Tests:** `node --test tests/` 23/23 (adds `fx.js` loads without a DOM); `node scripts/check.mjs` 7/7; `node scripts/contrast.mjs` 20/20.

### 2026-12-15 14:05 CST: Phase 04: Keyless lookup engine & launch links (✅ Complete)
- **Timeline:** started 2026-12-15 13:51 CST (claim commit beb904c) · finished 2026-12-15 14:05 CST · merged 2026-12-15 14:05 CST
- **Model:** n/a (manual session; ran as Opus 5.5 `claude-opus-5-5`, as listed)
- **Built:** `src/links.js` → `NXI.links` (`vt`, `ipinfo`, `encodeSegment`); `src/lookup.js` → `NXI.lookup` (10-source table per spec §2.1; global FIFO queue, one in flight, 250 ms gap, 8 s `AbortController` timeout, `prioritize`; in-memory cache with synchronous replay and listeners; failure states `pending/ok/empty/unavailable/hidden`; domain pipeline A → MX → NS → RDAP → first public A record through the IP pipeline; reserved / live-off / invalid skips; `abortPending`; `sectionState`; pure normalisers `rdapIp rdapDomain ripePrefix ripeRir internetdb ipinfo dnsAnswer hashlookup` with per-field `from`/`alt` provenance; `indicators`; `flag`; `_stats`, `_reset`, `configure`). 26 captured fixtures with `tests/fixtures/README.md`; `tests/lookup.test.mjs`, `tests/links.test.mjs`; `scripts/smoke_lookup.mjs`; `loadNXI(files, globals)`; `.gitleaks.toml`. Sample gets a Tor exit (`171.25.193[.]25`); golden test now 25 IOCs (16 IPs). ADR-0014 (tag list), ADR-0015 (engine details), spec amendment §4.7 (C1–C4). Docs: architecture (links, lookup engine, testing), THIRD_PARTY_NOTICES (endpoints, verified links, CIRCL CC BY), SECURITY S3, CHANGELOG; notes added to the Phase 05, 06 and 07 prompts.
- **CORS re-check (R1, curl, `Origin: null`, 13:52–13:58 CST):** ACAO `*` on rdap.org's 302 and on ARIN, RIPE, APNIC, Verisign and Nominet RDAP; on stat.ripe.net (both calls), InternetDB (200, 404 and 429), ipinfo and dns.google. CIRCL hashlookup still answers `Access-Control-Allow-Origin: https://hashlookup.circl.lu` (ADR-0002 stands). ipinfo gave 200 (no 429 hit).
- **Findings:** (1) RIPEstat `rir` at the brief's `lod=1` returns only the RIR name; `lod=2` gives allocation status and country (C1). (2) rdap.org answers 400 to an IPv6 with `%3A`, so `:` stays literal (ADR-0015 #2). (3) InternetDB rate-limits: 429 with `retry-after: 3582` after about 40 quick requests. (4) `pqc` is on nearly every host (8.8.8.8, GitHub Pages, Tor exits), so it is ignored by the indicators; `doublepulsar` joins the red list (ADR-0014). (5) rdap.org's Cloudflare front answers 403 HTML to Node's default User-Agent; browsers and curl are fine, so only the smoke script sets a UA. (6) `.de` has no RDAP service (rdap.org 404); `nic.uk` RDAP has no registration/expiry events, so no age is shown. (7) rdap.org → RIPE RDAP timed out once in curl (20 s) and once in the smoke run (8 s): degraded silently as designed.
- **Smoke run** (`node scripts/smoke_lookup.mjs 8.8.8.8 example.com e3b0…b855 192.168.1.1 171.25.193.25`, 14:00 CST, trimmed):
  - `8.8.8.8` 3.7 s, all 5 sources `ok`: network asn 15169 (ripe-prefix), org "Google LLC" (rdap-ip), handle NET-8-8-8-0-2, cidr 8.8.8.0/24, range 8.8.8.0 - 8.8.8.255, allocation "DIRECT ALLOCATION" (alt "ALLOCATED" from ripe-rir), holder "GOOGLE - Google LLC" (alt "Google LLC" from ipinfo), rir ARIN; location US 🇺🇸 Mountain View, California; exposure ports 53, 443, tags pqc → indicators gray ["2 ports"].
  - `example.com` 4.7 s: dns-a ok, dns-mx empty (null MX), dns-ns ok, rdap-domain ok: registrar "RESERVED-Internet Assigned Numbers Authority", created 1995-08-14, expires 2027-08-13, age 11,446 days; resolved 104.20.23.154 → AS13335 Cloudflare, tags cdn, 13 ports → amber ["cdn", "13 ports"].
  - `e3b0…b855` 0.6 s: hashlookup ok, known, source nsrl_legacy, size 0 → gray ["known file (CIRCL hashlookup)"].
  - `192.168.1.1`: skipped reserved, 0 requests. `171.25.193.25`: rdap-ip unavailable (8 s timeout), others ok: AS198093 DFRI, SE Stockholm, tags pqc/tor/self-signed → red ["tor", "self-signed", "3 ports"].
  - `stats {"queued":0,"inFlight":0,"requests":20,"maxInFlight":1,"cached":5}` (20 requests for 3 lookups + 1 chained IP; the hash and the reserved IP cost 1 and 0).
- **No invented values (spot-check):** `network.org` "Google LLC" ← `rdap-ip-8.8.8.8.json` `entities[GOGL].vcardArray[1]` `fn`; `domain.created` "1995-08-14T04:00:00Z" ← `rdap-domain-example.com.json` `events[eventAction=registration].eventDate`; `location.cc` "NL" ← `ripe-rir-193.0.6.139.json` `data.rirs[0].country`. `ageDays` and `flag` are the only derived fields (from `created` and `cc`).
- **Deviations:** RIR URL `lod=2` (C1); source state `pending` added and `noData`/`nxdomain`/`nullMx` flags (ADR-0015); `sectionState(entry, name)` provided here rather than in Phase 05 (prompt updated); gitleaks flagged a public Snap signing-key ID inside CIRCL's response, so `.gitleaks.toml` allowlists that exact value in those fixture paths only (checked: the value elsewhere is still flagged). Fixture bodies are unmodified; response headers were summarised in the fixture README and not committed.
- **Follow-ups:** Phase 05 renders from the entry model (notes in its prompt) and handles CIRCL's CC BY acknowledgement. Phase 06 lists the InternetDB 429 limit, `.de` without RDAP, RDAP timeouts, and finds Shodan's terms page (`/legal` is 404). Phase 07 confirms rdap.org works from browsers (UA finding) and records InternetDB 429 behaviour.
- **Tests:** `node --test tests/` 46/46 (shell 6, extract 16, links 4, lookup 20: normalisers vs every fixture, malformed input, flag, indicators, sequential queue with max concurrency 1 and the gap, fetch options, cache replay with zero fetches, failure states incl. 8 s timeout, ipinfo 401/403/429 hidden, InternetDB 404/429, prioritize, domain chain, NXDOMAIN and reserved A, hash states, skips, abortPending, `_stats`); `node scripts/check.mjs` 7/7; `node scripts/contrast.mjs` all pass; local `gitleaks detect` clean.

### 2026-12-15 14:23 CST: Phase 05: Popover card UI (✅ Complete)
- **Timeline:** started 2026-12-15 14:07 CST (claim commit 428c04b) · finished 2026-12-15 14:23 CST · merged 2026-12-15 14:23 CST
- **Model:** n/a (manual session; ran as Opus 5.5 `claude-opus-5-5`, as listed)
- **Built:** `src/card.js` → `NXI.card` (pure `positionCard`, `buildModel`, formatters; DOM controller with progressive keyed sections, skeletons, "unavailable from keyless source", notes for reserved / Live lookups off / cancelled, side-by-side `alt` values, source footnotes, CPE collapse, CIRCL CC BY link, neutral reputation block, VT and IPinfo launch buttons; dialog semantics, focus in/out, Tab cycling, dismissal on outside pointerdown / Esc / ✕ / window or pane scroll; ResizeObserver repositioning). `src/audio.js` → `NXI.audio` (B5 voices, gesture-primed `AudioContext`, 60 ms hover throttle, default off). `src/app.js`: delegated click / Enter / Space on `#iocs`, hover and focus blips, Raw/Defanged updates the open card, Live lookups off → `abortPending`. Card styles and indicator/brand variables in `src/styles.css`. ADR-0016 (brand colours), ADR-0017 (interaction details), ADR-0018 (header link), spec amendment §4.8.
- **Owner request mid-phase (Nick, 2026-12-15):** a header button left of "Live lookups" whose label and URL are set at the top of the JavaScript file, hidden for labels under 2 characters. Built as `CUSTOM_LINK_LABEL` / `CUSTOM_LINK_URL` in `src/app.js` (empty by default, so hidden; also hidden for a non-http(s) URL), ADR-0018. Verified in Chromium with temporary values ("Runbook" → `https://example.com/`): rendered before `#toggle-live` with `target="_blank" rel="noopener noreferrer"`; values reverted before commit.
- **Brand colours:** VirusTotal `#0b4dda` (fill of https://www.virustotal.com/gui/images/favicon.svg), IPinfo `#3091cf` + `#1e283a` (fills of the logo on https://ipinfo.io/). White on VT 6.80:1; navy on IPinfo blue 4.28:1, AA as large text (1.2rem bold).
- **Browser QA (Chromium via Claude in Chrome, served from `http://127.0.0.1:8791` because the extension refuses `file://`; 14:12–14:21 CST):** sample pasted → 25 IOCs, 0 requests. 8.8.8.8: all five sources live (Mountain View, California, US; AS15169, 8.8.8.0/24, ARIN; ports 53, 443, tags pqc → gray "2 ports"), requests strictly sequential (5 resource timings, 0 overlaps, `maxInFlight` 1), VT and IPinfo buttons correct. example.com: registrar, 1995-08-14 (31 years old), expires 2027-08-13, NS, null MX, resolves to 104.20.23.154 with live Location/Network/Exposure, amber "cdn · 13 ports". Empty-file SHA-256: **CIRCL was CORS-blocked → "unavailable from keyless source"** plus the VT button (ADR-0002 as predicted). Tor exit 171.25.193.25: red "tor · self-signed · 3 ports"; Defanged while open updated the header. Esc closed and returned focus to the row; Enter opened a `role="dialog"` card labelled by its value with focus inside; outside pointerdown, same-row click, `#iocs` scroll and window scroll all closed it; reserved 10.20.30.40 showed the note with 0 requests; a finished entry replayed instantly with 0 requests; four corners plus centre stayed inside the 8 px margin; network killed mid-load (page `fetch` replaced by a rejecting stub) → all three sections "unavailable from keyless source", buttons intact; light theme checked; Sounds off by default with no `AudioContext` until enabled (then `running`); no console errors (the console tool did not surface CORS network messages). rdap.org timed out at 8 s on several lookups during QA; the cards degraded as designed.
- **Fixed during QA:** the card was measured with `getBoundingClientRect()` while its open animation scaled it to 97 %, so near the right/bottom edge it overhung by a few pixels; now positioned from `offsetWidth`/`offsetHeight` (ADR-0017 #5). The "Resolves to" source line now sits above the nested sections.
- **Deviations:** display buttons and header toggles keep the card open, so Raw/Defanged and Live off are reachable with a card open (ADR-0017 #1); same-row click toggles; fake clock/fetch moved from `lookup.test.mjs` to `tests/helpers.mjs`.
- **Not done / follow-ups:** the first `nxi_card_demo.gif` export was cancelled at Brave's save dialog; re-recorded and saved by Nick as `docs/qa/NXI_phase05-card-demo.gif` (IP, domain and hash cards; added 2026-12-15 14:43 CST). Screenshots in `docs/qa/NXI_phase05-*.jpg`. Reduced motion was verified by the CSS rule only (no emulation tool). `file://` and Brave card checks, long-value truncation and the header link's S5 audit are left to Phase 07 (notes in its prompt). Phase 06 documents the header link and the observed limits (note in its prompt).
- **Tests:** `node --test tests/` 68/68 (card 22 new: positioning incl. a full-viewport sweep, model from real fixture entries, formatters, audio, header link); `node scripts/check.mjs` 7/7; `node scripts/contrast.mjs` all pass (new: indicator levels and brand labels in both themes).

### 2026-12-15 14:49 CST: Phase 06: README, usage & limitations (✅ Complete)
- **Timeline:** started 2026-12-15 14:45 CST (claim commit 928a810) · finished 2026-12-15 14:49 CST · merged 2026-12-15 14:49 CST
- **Model:** n/a (manual session; ran as Sonnet 5.5 `claude-sonnet-5-5`, as listed)
- **Built:** `README.md` (what/quick start/usage; live-vs-link-out table per source and IOC type with CORS from Phase 04; Known limitations incl. ipinfo 401/429, CIRCL CORS, InternetDB 429, no-RDAP ccTLDs, rdap.org 8 s timeouts, `pqc` ignored, Brave Shields and MD5/SHA-1 VT links marked pending Phase 07; Privacy and opsec incl. DNS tip-off; header link setting); `docs/NXI_USER-GUIDE.md` (panes, custom link, card anatomy, state meanings, indicators rule, dismissal per ADR-0017); `THIRD_PARTY_NOTICES.md` (links re-verified); `SECURITY.md` (reporting route, threat summary); CHANGELOG. No `src/` or `index.html` change.
- **Link check (`curl -sL`, 2026-12-15 14:48 CST):** 200 for about.rdap.org, stat.ripe.net/docs, RIPEstat terms, internetdb.shodan.io/docs, Google DNS terms, ipinfo.io and its terms, circl.lu hashlookup page, virustotal.com/gui/home/upload and favicon.svg, ipinfo logo svg, IANA TLD file, IANA licensing-terms, ICANN terms (`icann.org/en/data-protection/terms-of-service`). Every relative path in README, guide, notices and SECURITY exists.
- **Findings:** `https://www.iana.org/help/terms-of-service` (in THIRD_PARTY_NOTICES since Phase 03) answers 404; replaced with ICANN's terms page linked from IANA's footer. **No Shodan general terms page found** (`www.shodan.io/legal`, `/terms`, `/terms-of-service`, `help.shodan.io/…` 404; `account.shodan.io/legal*` serves a 404 page with status 200); notice says so instead of linking a guess. VirusTotal's terms URLs on its docs site redirect to unrelated Google Cloud terms, so only its public page is linked.
- **Deviations:** none from the prompt; no ADR needed.
- **Follow-ups:** Phase 07 fills in Brave Shields and MD5/SHA-1 VT results in the README bullets and retries the Shodan terms page (hand-off added to its prompt).
- **Tests:** `node --test tests/*.test.mjs` 68/68; `node scripts/check.mjs` 7/7 ok.
