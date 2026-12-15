# NXI Architecture

*Skeleton from Phase 01; later phases fill the marked sections.*

## Overview
A single page (`index.html`) with a memo pane, an extracted-IOC pane and the Raw / Defanged / Copy all buttons. Clicking an IOC opens a popover card enriched from keyless, CORS-enabled sources. Classic scripts sharing `globalThis.NXI`; no build, no dependencies (ADR-0007). *To be filled by Phase 02.*

## File layout
```
nxioc/
├── index.html                  # the app: three panes + header controls; meta CSP; classic <script> tags in order
├── src/
│   ├── styles.css              # themes (dark default / light), layout, card, skeletons, motion, reduced-motion
│   ├── tlds.js                 # GENERATED IANA TLD snapshot (scripts/update_tlds.mjs), data only
│   ├── extract.js              # PURE: refang, match, classify, dedupe, group, defang  -> NXI.extract
│   ├── links.js                # PURE: VirusTotal / IPinfo launch-URL builders          -> NXI.links
│   ├── lookup.js               # sources, queue, cache, timeouts; PURE normalisers + indicators rule -> NXI.lookup
│   ├── card.js                 # popover card: render, skeletons, positioning, dismissal -> NXI.card
│   ├── audio.js                # Web Audio hover blips (default off)                    -> NXI.audio
│   └── app.js                  # wiring: memo input, list rendering, buttons, prefs, toggles
├── samples/NXI_mixed-sample.txt  # mixed paste used for QA (documentation ranges + public infra only)
├── scripts/
│   ├── check.mjs               # policy gates (forbidden APIs, fetch placement, CSP, link attrs, layout)
│   ├── update_tlds.mjs         # regenerates src/tlds.js from IANA (dev-time network only); --check
│   └── phase_timeline.py       # visual timeline generator (method tool, not prefixed)
├── tests/                      # node:test + node:vm, zero deps; tests/fixtures/*.json = captured API responses
├── docs/                       # NXI_SPECIFICATION.md, NXI_DECISIONS.md, NXI_ARCHITECTURE.md, NXI_TIMELINE.svg,
│                               # NXI_USER-GUIDE.md (06), NXI_QA.md + NXI_THREAT_MODEL.md (07), NXI_FINAL-REPORT.md (08); all prefixed
├── prompts/                    # NXI_shared-instructions.md, NXI_phase-NN-*.md, NXI_change-request-template.md (prefixed)
├── .github/                    # CI (pinned actions, gitleaks), issue/PR templates, Dependabot (actions only)
├── .claude/commands/           # phase.md, phase-add.md
└── README.md LICENSE NOTICE SECURITY.md CONTRIBUTING.md CODE_OF_CONDUCT.md CHANGELOG.md THIRD_PARTY_NOTICES.md CLAUDE.md
    NXI_IMPLEMENTATION_PLAN.md (prefixed)
```

## Data flow
extract (paste → refang → match → classify → dedupe → group) → list (Raw/Defanged) → click → lookup queue (sequential, session cache, timeouts, silent failure) → card (progressive sections, launch buttons). *To be filled by Phases 03, 04 and 05.*

## Security model
See `docs/NXI_SPECIFICATION.md` §4.3 (S1–S6). Enforced by `scripts/check.mjs` (Phase 02) and gitleaks in CI. *Threat model: Phase 07.*

## Testing
`node --test tests/` (`node:test` + `node:vm`, no dependencies) and `node scripts/check.mjs`. *To be filled by Phase 02.*
