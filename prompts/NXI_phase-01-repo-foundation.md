# NXI Phase 01: Repository foundation & governance

**Model:** Sonnet 5.5 (`/model claude-sonnet-5-5`) · **Depends on:** 00 · **Branch:** `phase-01-repo-foundation` · **Gate:** auto

## Read first
`CLAUDE.md`, `prompts/NXI_shared-instructions.md`, and the spec sections §4.1 (A4, A7), §4.3 (S4, S6), §4.4. ADR-0004, ADR-0007, ADR-0009. Phase Log entry for Phase 00.

## Goal
A private GitHub repository with complete governance files, CI that runs the (still empty) quality gates plus gitleaks, and a docs skeleton, so every later phase builds on a clean, publishable baseline.

## Tasks
1. **Licence and notices:** `LICENSE` (MIT, `Copyright (c) 2026 <name>`, with the name taken from `git config user.name` (ask Nick if it is unset)), `NOTICE` (project name, licence and the third-party services it calls, by name only), `THIRD_PARTY_NOTICES.md` (no bundled third-party code; list the external services of spec §2.1 and their public terms pages *as links to be verified in Phase 06*, without quoting terms).
2. **Governance:** `README.md` (stub: one paragraph, "open `index.html`", status "in development"; Phase 06 writes the full one), `SECURITY.md` (how to report privately; the S1–S6 baseline in short), `CONTRIBUTING.md` (vanilla-only rule, no deps, how to run `node --test tests/` and `node scripts/check.mjs`, Conventional Commits), `CODE_OF_CONDUCT.md` (Contributor Covenant 2.1, contact by GitHub private reporting), `CHANGELOG.md` (Keep a Changelog, `[Unreleased]`).
3. **Editor and ignore files:** `.editorconfig` (2 spaces, LF, UTF-8, final newline), `.gitignore` (OS/editor junk, `node_modules/`, `*.log`, `.env*`, `scratch/`, `*.har`, which is DevTools exports that may hold IOCs). No `.dockerignore` (ADR-0009).
4. **`.github/`:** `workflows/ci.yml` on push and PR to `main`: `actions/checkout` and `actions/setup-node` **pinned by commit SHA** (look the SHAs up with `gh api`, never guess them), Node 22 or newer; steps `node --test tests/` and `node scripts/check.mjs`, each guarded with `if [ -e … ]` so CI is green before Phase 02 creates them; a gitleaks job (`gitleaks/gitleaks-action` pinned by SHA, or the gitleaks binary from its release with a checksum). Add `ISSUE_TEMPLATE/bug_report.md`, `feature_request.md`, `PULL_REQUEST_TEMPLATE.md`, and `dependabot.yml` for `github-actions` only (weekly).
5. **Docs skeleton:** `docs/NXI_ARCHITECTURE.md` with headings Overview, File layout (copy the layout from the shared instructions §2), Data flow (extract → list → click → lookup queue → card), Security model (link to spec §4.3), Testing, and "To be filled by Phase NN" notes.
6. **Private GitHub repo:** `gh repo create nxioc --private --source . --remote origin` (or the name Nick's other repos use; check `gh repo list --limit 5`), then push `main`. Never make it public (owner question 8).
7. Run gitleaks locally over the history if it is installed (`gitleaks detect`); otherwise rely on CI and note it.

## Out of scope
Any `index.html`, `src/` or test code (Phase 02 onward). Final README content (Phase 06).

## Tests
CI runs green on the pushed `main` (`gh run watch` or `gh run list`). `git status` clean.

## Acceptance criteria
- Every file in spec §4.4 exists (except `.dockerignore`, ADR-0009), and none contains a `{{` marker or a TODO without a phase number.
- The GitHub repo exists, is **private** (`gh repo view --json visibility`), and its first CI run passed.
- Actions are pinned by full commit SHA.

## Phase-specific docs
README stub, CONTRIBUTING, SECURITY, CHANGELOG `[Unreleased]` ("Repository foundation"), `docs/NXI_ARCHITECTURE.md` skeleton. Then the standard close-out checklist.
