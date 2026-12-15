# NXI Architecture

*Skeleton from Phase 01; later phases fill the marked sections.*

## Overview
A single page (`index.html`) with a memo pane, an extracted-IOC pane and the Raw / Defanged / Copy all buttons. Clicking an IOC opens a popover card enriched from keyless, CORS-enabled sources. Classic scripts sharing `globalThis.NXI`; no build, no dependencies (ADR-0007).

**Load order** (`index.html`, all `defer`): `tlds → extract → links → lookup → card → audio → app → fx`. Each file is an IIFE that attaches its namespace to `globalThis.NXI` (`NXI.TLDS`, `NXI.extract`, `NXI.links`, `NXI.lookup`, `NXI.card`, `NXI.audio`, `NXI.fx`); only `app.js` and `fx.js` touch the DOM at load, and only when their elements exist. As of Phase 03, `tlds.js`, `extract.js` and `app.js` are complete; `links.js`, `lookup.js`, `card.js` and `audio.js` are filled in by Phases 04 and 05.

**Shell (Phase 02).** `app.js` applies the theme (`nxi.theme`, else `prefers-color-scheme`), binds the Live lookups (default on, `nxi.live`) and Sounds (default off, `nxi.sound`) toggles, the Raw/Defanged two-state toggle (`aria-pressed`, exposed as `NXI.display.mode`, with `NXI.display.onChange(fn)` for listeners) and a 150 ms debounced memo listener that calls `NXI.extract.extract`, renders the list and writes the count to `#iocs[data-count]`. Preferences read as `NXI.prefs.live.on` / `NXI.prefs.sound.on`. Storage failures fall back to in-memory state. Themes swap CSS custom properties on `<html data-theme>`; layout is a three-column grid collapsing to one column under 900 px.

**Theme and motion (Phase 03a, spec §4.6, ADR-0013).** NXIOC Extractor mirrors the Nx-Bookmarks page. Variables per theme: `--bg --panel --text --muted --accent --on-accent --accent-soft --border --radius --glass --shadow --glow --fx-accent --fx-muted`. The header is sticky glass (`backdrop-filter: blur(12px)`) with a gradient accent line (`::after`); panes are solid panels; the three action buttons (`.btn-action`, Copy all `.primary`) and the IOC list use accent-soft hovers and a 2 px, 120 ms lift; the list fades in over 160 ms (`@keyframes nxi-in`). The Sounds and Theme toggles are icon buttons (♪/✕ and ◐) whose `aria-label`/`aria-pressed` carry the state. `src/fx.js` → `NXI.fx` draws the canvas `#bg-fx` (z-index −1, `aria-hidden`): grid, particles with links, pointer push/links/halo, scan line; it reads `--fx-accent`/`--fx-muted`, re-reads them on theme change (MutationObserver), pauses on `visibilitychange`, and stops and hides itself under `prefers-reduced-motion: reduce` (live). `NXI.fx.controller` exposes `stop()`, `play()`, `isRunning()`; tuning lives in `NXI.fx.config`. The reduced-motion CSS block still removes every transition, animation and transform.

## Extraction (Phase 03)
`src/extract.js` → `NXI.extract`, pure (no DOM), loaded in `node:vm` by the tests.

**Pipeline.** `extract(text)`:
1. **Cap.** Input over `MAX_INPUT` (5 MiB of characters) is cut at the last whitespace before the cap and `truncated: true` is returned; the list shows a notice (ADR-0012 #8).
2. **Refang (R3)** on a copy: `[.]` (fast `split/join`), then one case-insensitive regex for `(.)`, `{.}`, `[dot]`, `(dot)`, `{dot}`, `[:]`, `[://]`, `[at]`, `[@]`, `hxxp(s)`. Internally a refanged dot becomes the sentinel `\u0001`, so a token still "knows" it was written defanged (context for ADR-0012 #1). The public `refang(text)` returns real dots.
3. **Scan.** One pass over char codes splits the text into tokens of `[A-Za-z0-9_.:-]` (plus the sentinel). Only tokens that contain `.` or `:` (IP or domain candidates) or are at least 32 characters long (hash candidates) are examined; ordinary words cost one table lookup per character.
4. **Per token.** Hash pieces first (split on `._:-`, exactly 32/40/64 hex, not all digits). Then, unless a Latin/Greek/Cyrillic letter touches the token: strict IPv6 on the whole token (trailing `.` or single `:` trimmed); otherwise split on `:` (ports, `scheme:`, `sha256:`) and test each part as IPv4, then as a domain (labels 1–63 `[a-z0-9-]`, no edge hyphen, ≤ 253, ≥ 2 labels, TLD in `NXI.TLDS`, file-extension TLDs only with defang/URL/email context), then as an IPv4 range `a-b`.
5. **Dedupe and group (R5).** One `Set` of keys (`4:` IPv4, `6:` expanded IPv6 groups, `d:` lower-case domain, `h:` lower-case hash). Groups `ips`, `domains`, `hashes` in first-appearance order.

**IOC model.** `{ value, type: 'ipv4'|'ipv6'|'domain'|'md5'|'sha1'|'sha256', reserved?: string }`. `value` is the raw (refanged, lower-cased except IPv4) form used for lookups and links; `reserved` is the `classifyIp` label. `extract` returns `{ ips, domains, hashes, total, truncated }`.

**Other exports.** `refang(text)`, `classifyIp(value)` (label or `null`; Phase 04 uses it to skip lookups), `defang(iocOrValue[, type])` (R2: last `.` → `[.]`, IPv6 last `:` → `[:]`, hashes unchanged), `format(result, mode)` (Copy all text: one per line, IPs then domains then hashes), `isIPv4`, `isIPv6`, `isDomain`, `hashType`, `MAX_INPUT`.

**Reserved ranges (R6 + ADR-0012 #6).** IPv4: 0.0.0.0 unspecified, 0.0.0.0/8 this network, 10/8, 172.16/12, 192.168/16 private (RFC 1918), 100.64/10 CGNAT, 127/8 loopback, 169.254/16 link-local, 192.0.0/24 IETF protocol assignments, 192.0.2/24, 198.51.100/24, 203.0.113/24 documentation, 198.18/15 benchmarking, 224/4 multicast, 240/4 reserved, 255.255.255.255 broadcast. IPv6: `::` unspecified, `::1` loopback, `::ffff:0:0/96` IPv4-mapped, fc00::/7 unique local, fe80::/10 link-local, fec0::/10 site-local (deprecated), ff00::/8 multicast, 2001:db8::/32 documentation.

**TLD snapshot.** `src/tlds.js` is generated by `node scripts/update_tlds.mjs` from `https://data.iana.org/TLD/tlds-alpha-by-domain.txt` (lower-cased, comments dropped, IDNs kept as punycode; the header records IANA's version line). `node scripts/update_tlds.mjs --check` exits 1 when the committed file differs from a fresh fetch. It needs network, so CI does not run it; refresh it by hand before a release.

**Performance (R7).** Node, 2 MiB generated mixed text: median of 5 about 97 ms (was 227 ms with a regex tokenizer; see the Phase 03 log). Chromium and Brave over `file://`: extraction plus list rendering for a 2 MiB paste with about 27,000 IOCs takes 127–156 ms; the browser's own rendering of 2 MiB in the memo `textarea` adds one 380–770 ms task (measured in Phase 03a once frames were forced; Phase 03's headless runs missed it). Phase 07 decides on a mitigation (for example `wrap="off"`). Pathological 2 MiB inputs (`[.]` repeated, one huge dotted or colon token, all hex) take 25–125 ms.

## IOC list (Phase 03)
`app.js` renders `#iocs`: for each non-empty group a `section.ioc-group` with `h3` "IP addresses (N)" / "Domains (N)" / "Hashes (N)" and a `ul.ioc-list` of rows `<li class="ioc" tabindex="0" data-value data-type [data-reserved]>` holding `span.ioc-value` (monospace, Raw or Defanged), `span.chip` (IPv4, IPv6, domain, MD5, SHA-1, SHA-256) and, for reserved IPs, `span.marker` "private/reserved" with the label as `title`. Each row also carries its IOC object as the expando `row.nxiIoc`. First 500 rows per group, then "Show N more" (ADR-0011). `#iocs-empty` is the empty state. The list scrolls inside the pane (`.ioc-pane` height capped to the viewport).
- **Raw/Defanged** rewrite `span.ioc-value` text of rendered rows in place; nothing is re-extracted.
- **Copy all** copies `NXI.extract.format(result, mode)` (all IOCs, not just rendered rows) with `navigator.clipboard.writeText`; if that is missing or rejects, a temporary off-screen `textarea` plus `document.execCommand('copy')` (focus restored). Both paths verified in Chromium and Brave over `file://`.
- **Status.** `#status` (`role="status"`, polite) announces "N IOCs found" when the count changes and "Copied N IOCs (mode)". `#iocs` itself is no longer an `aria-live` region (a long list read aloud on every keystroke is noise).
- `NXI.app` exposes `copyText(text, env)` and `fallbackCopy(text, doc)` for tests; `app.js` only initialises when `#memo` exists, so it loads in `node:vm`.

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
memo `input` (150 ms debounce) → `NXI.extract.extract` (cap → refang → scan → classify → dedupe → group) → `IocList.render` (paged rows, Raw/Defanged) → Copy all. No network request anywhere in this path (S2; verified with DevTools Network in Chromium and Brave). Then: click → lookup queue (sequential, session cache, timeouts, silent failure) → card (progressive sections, launch buttons). *Lookup and card: Phases 04 and 05.*

## Security model
See `docs/NXI_SPECIFICATION.md` §4.3 (S1–S6). Enforced by `scripts/check.mjs` and gitleaks in CI. *Threat model: Phase 07.*

## Testing
`node --test tests/` (`node:test` + `node:vm`, no dependencies) and `node scripts/check.mjs`; CI runs both plus `node scripts/contrast.mjs`.
- `tests/helpers.mjs` `loadNXI(files)` loads the named `src/` files into one fresh `vm` context and returns its `NXI`.
- `scripts/check.mjs` gates: forbidden APIs (`innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval(`, `new Function`, import/export, `XMLHttpRequest`, `WebSocket`, `sendBeacon`, `console.*`), `fetch(` only in `lookup.js`, exact CSP meta tag and no inline script/style/handlers/external URLs in `index.html`, `target="_blank"` with `rel="noopener noreferrer"`, `localStorage` keys limited to `nxi.theme|sound|live`, every script compiles and no package dependencies, script order. Prints the `src/*.js` line total.
- `scripts/contrast.mjs` (reworked in Phase 03a for the Nx variables: text, muted and accent on bg/panel/accent-soft, on-accent on accent, accent on accent-soft at 3:1) computes WCAG contrast for each theme pair (text 4.5:1, focus ring 3:1); includes text on the hovered-row background since Phase 03; all pass (lowest: dark toggle-on 6.65:1, light button 6.16:1).
- `tests/extract.test.mjs` (Phase 03): 97 table cases (each type positive and negative, every R3 form, boundaries), refang, dedupe, grouping, 50 `classifyIp` cases (every range plus public neighbours), defang round-trips, the golden output of `samples/NXI_mixed-sample.txt`, the input cap, hostile inputs, a 1,000-iteration fuzz loop, a 2 MiB performance budget (< 250 ms median) and both clipboard paths with fake `navigator`/`document`.
- `node scripts/update_tlds.mjs --check` is a manual step (needs network).
