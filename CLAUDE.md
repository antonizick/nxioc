# NXIOC Extractor (NXI): Agent Instructions

These rules apply to every AI agent working in this repository. They are **mandatory**.

## What this project is
**NXIOC Extractor** is a single-page, zero-API-key IOC extractor for SOC work. The user pastes text into a memo pane; the middle pane lists the IPs, domains and hashes found in it, shown raw or defanged. Left-clicking an IOC opens a popover card. The card enriches the IOC live from keyless, CORS-enabled endpoints (RDAP, RIPEstat, Shodan InternetDB, Google DNS-over-HTTPS, ipinfo, CIRCL hashlookup) and always ends with VirusTotal and IPinfo launch buttons. Stack: **vanilla HTML, CSS and JavaScript only**, as classic scripts opened straight from `file://`. No frameworks, no build, no runtime dependencies. Tests use Node's built-in `node:test` and `node:vm`.

## Naming and timestamps (mandatory)
- **Project prefix: `NXI`.** Project documents are named `NXI_<NAME>` (`NXI_IMPLEMENTATION_PLAN.md`, `docs/NXI_DECISIONS.md`, `prompts/NXI_phase-NN-<slug>.md`…) so they can be told apart from other projects' documents without their path. Any new project-specific document gets the prefix. `CLAUDE.md`, `README.md`, `LICENSE`, `SECURITY.md`, `CONTRIBUTING.md`, `CHANGELOG.md` and the like keep their conventional names.
- **Timestamps everywhere a date is recorded** (Phase Log, ADRs, amendments, owner questions, vault log, "Last updated"): `YYYY-MM-DD HH:MM TZ`, from `date '+%Y-%m-%d %H:%M %Z'` at the moment you write it. Never a bare date, never guessed.

## Source-of-truth documents (read before working)
| File | Purpose |
|---|---|
| `docs/NXI_SPECIFICATION.md` | Canonical spec. **The Amendments section (§4) overrides earlier sections.** |
| `NXI_IMPLEMENTATION_PLAN.md` | Phase table, status, owner questions, phase log. **Keep it accurate.** |
| `prompts/NXI_shared-instructions.md` | Conventions and close-out checklist for every phase |
| `prompts/NXI_phase-NN-*.md` | The prompt for the phase you are executing (start sessions with `/phase`) |
| `docs/NXI_DECISIONS.md` | ADR log; append, never rewrite |

## Mandatory documentation upkeep
Documentation is part of the deliverable. A phase is **not complete** until all of the following are done:
1. `NXI_IMPLEMENTATION_PLAN.md`: set the phase's status as icon plus word (`🔄 In progress` when you start; `✅ Complete` or `⛔ Blocked` at the end) and add a timestamped Phase Log entry whose **first bullet is the Timeline** (`started` = the claim commit's time, `finished` = `date` as your last step, `merged`, any `blocked` interval; format in the plan's Phase Log header), then built, deviations, follow-ups, tests. **`🔄 In progress` must be committed to `main` before any other work** (the claim protocol in `prompts/NXI_shared-instructions.md` §1a), because parallel agents read the status from `main`. A status that exists only on a phase branch or in a worktree does not count.
2. `CHANGELOG.md`: add entries under `[Unreleased]`.
3. Update every affected document: README, SECURITY, `docs/NXI_ARCHITECTURE.md`, guides, THIRD_PARTY_NOTICES, `.gitignore`.
4. `docs/NXI_DECISIONS.md`: add an ADR for any non-trivial choice or deviation. If the spec changes, add an amendment.
5. **Later phase prompts:** if your work changes an assumption a later prompt relies on, edit that prompt.
6. The Obsidian project note `/home/nick/Documents/02 Projects/NXI Implementation Plan.md`: update the status table (icons), the `updated:` field and add a timestamped log line.
7. Any host OS change must also be documented in `/home/nick/Documents/04 Resources/OSMods/` (read its README first).

## Risk rule (mandatory)
Sessions may run with bypassed permissions. **If an action looks high-risk, irreversible or a bad idea, stop and ask Nick instead of doing it.** In an interactive session, ask. In a hands-off session (`/phase NN --auto` or `PHX_AUTO=1`, started by PhaseHypervisor), block the phase with the question recorded (block-with-question, `prompts/NXI_shared-instructions.md` §1b). Examples: deleting data you did not create, touching another project's files outside the scope your prompt names, changing system-wide config not covered by the prompt, spending money beyond a stated cap, making a repo public, publishing a release, force-pushing shared history.

## Engineering rules
- Stay within the phase's scope; record out-of-scope findings as follow-ups in the Phase Log.
- Tests, lint and type checks must pass before a phase closes: `node --test tests/` and `node scripts/check.mjs`.
- Never commit secrets, personal data, real incident data or `.env` files. Fixtures use documentation ranges, `example.com` and well-known public infrastructure (spec S6).
- Follow the security and privacy baseline in the spec's Amendments (§4.3): `textContent` only, no `innerHTML`/`eval`, no request except on click, `fetch` only in `src/lookup.js`, no keys, no telemetry, no third-party assets.
- **No dependencies.** No npm packages, CDNs, web fonts or frameworks; no ES modules (ADR-0007). Never invent a verdict, score or brand colour: show only what a source returned.
- Git: branch `phase-NN-<slug>` in its own worktree `../nxioc-phase-NN`; the main checkout stays on `main`. Conventional Commits, commit at checkpoints. **Git authority (standing instruction from Nick):** commit, merge, push and create **private** GitHub repos without asking, at checkpoints and at close-out. Only making a repo **public**, publishing a GitHub **release**, or force-pushing shared history needs Nick's explicit confirmation (in hands-off mode: block-with-question). If an action looks high-risk or a bad idea, stop and ask anyway.
- Reference machine: Omarchy Linux (kernel 7.2.8), Node v26.8.1, Python 3.14.8, gh 2.103.2; browsers `/usr/bin/chromium`, `/usr/bin/brave` (QA targets) and `/usr/bin/microsoft-edge-stable` (not a QA target). Browser automation is available through the Claude in Chrome tools; if they cannot drive a browser, ask Nick to perform the check and report.
