# NXI Phase 03: Extraction core & IOC list

**Model:** Opus 5.5 (`/model claude-opus-5-5`) · **Depends on:** 02 · **Branch:** `phase-03-extraction-core` · **Gate:** auto

## Read first
`CLAUDE.md`, `prompts/NXI_shared-instructions.md`, and the spec sections §1, §4.1 (A3), §4.2 (R2, R3, R4, R5, R6, R7, R14), §4.3 (S1, S2, S6). ADR-0003, ADR-0007. Phase Log entries for Phases 01 and 02. **Parallel note:** Phase 04 may be running at the same time. It owns `src/links.js`, `src/lookup.js` and `tests/lookup*.test.mjs`, so do not edit those files.

## Goal
A correct, fast, pure extractor (`src/extract.js`) and a live IOC pane. Pasting any amount of text fills the middle pane within a moment with grouped, de-duplicated IPs, domains and hashes. The orange buttons switch between raw and last-dot-defanged display and copy the whole list. No network request is ever made during extraction.

## Tasks
1. **`scripts/update_tlds.mjs`** (Node built-ins): fetch `https://data.iana.org/TLD/tlds-alpha-by-domain.txt`, lower-case it, drop comments, convert IDN `xn--` entries as-is (match punycode only), and write `src/tlds.js` as `NXI.TLDS = new Set([...])` with a header recording the file's own "Version … Last Updated …" line. `--check` exits 1 if the committed file differs from a fresh fetch (CI must **not** run `--check`, which needs network; document it as a manual step).
2. **`src/extract.js` → `NXI.extract`**, pure, no DOM:
   - `refang(text)` per R3 (work on a copy);
   - `extract(text) → { ips: Ioc[], domains: Ioc[], hashes: Ioc[], total }` where `Ioc = { value, type: 'ipv4'|'ipv6'|'domain'|'md5'|'sha1'|'sha256', reserved?: string }`;
   - IPv4 with octet bounds and no leading-zero ambiguity (reject `01.2.3.4`), not inside a longer dotted number (version strings like `1.2.3.4.5`);
   - IPv6 strict (8 groups, or `::` compression, optional embedded IPv4 tail), at token boundaries, reject `::` alone and timestamps like `12:30:45`;
   - domains: labels 1–63 chars `[a-z0-9-]`, not starting or ending with `-`, total ≤ 253, at least two labels, last label in `NXI.TLDS`; hosts from URLs (`scheme://host[:port]/…`, including refanged `hxxp`) and email domains; strip trailing dots; exclude IPs from domain results;
   - hashes: hex runs of exactly 32/40/64 chars bounded by non-hex characters; lower-case;
   - `classifyIp(value) → reserved label or null` (R6 list: RFC 1918, loopback, link-local, CGNAT, documentation 192.0.2/24 198.51.100/24 203.0.113/24 and 2001:db8::/32, multicast, unspecified, broadcast, ULA fc00::/7, fe80::/10, ::1). Export it; Phase 04 uses it to skip lookups;
   - `defang(ioc)` per R2 (last `.` → `[.]`; IPv6 last `:` → `[:]`; hashes unchanged);
   - de-duplicate and group per R5.
   Must not throw on any input (including 10 MB, binary-looking text, emoji, RTL text); add a guard that truncates input beyond a documented cap (for example 5 MB) with a visible notice.
3. **IOC list rendering** in `src/app.js` (Phase 05 will add click handling): group headings with counts ("IP addresses (3)"), one focusable row per IOC (`<li tabindex="0" data-value data-type>`) showing the value in monospace in the current Raw/Defanged mode, a small type chip, and a "private/reserved" marker. For long lists, render progressively (`requestAnimationFrame` chunks of about 500) or cap with "Show N more". Pick one and record an ADR (R7). Empty state when there is no IOC.
4. **Buttons:** Raw/Defanged re-render values without re-extracting; **Copy all** writes the list in the current mode, one per line, grouped as displayed (`navigator.clipboard.writeText`, with a `document.execCommand('copy')` fallback via a temporary textarea if clipboard is unavailable on `file://`; test both) and shows a brief "Copied N" status in an `aria-live` region.
5. **Performance (R7):** in Node, time `extract()` on a generated 2 MB mixed text (median of 5) and record it in the Phase Log; it must be under 250 ms on the reference machine. Profile and fix if not (single-pass scanning, precompiled regexes, no catastrophic backtracking).
6. **`samples/NXI_mixed-sample.txt`:** about 60 lines of realistic report prose mixing raw and defanged IOCs: public IPs (8.8.8.8, 1.1.1.1, 9.9.9.9, a Tor-exit-style public address you confirm is listed by InternetDB as `tor` when Phase 04 captures fixtures, otherwise leave a placeholder comment for Phase 04), documentation IPs, RFC 1918, IPv6 (2001:4860:4860::8888, 2001:db8::1), domains (example.com, `evil[.]example[.]net`, a URL with `hxxps://`), emails, look-alikes that must **not** match (`readme.md`, `file.exe`, version `1.2.3.4.5`, `12:30:45`, a 31-hex string), and one each of MD5/SHA-1/SHA-256 for a well-known benign file whose hashes you can compute locally (for example the empty file: `d41d8cd98f00b204e9800998ecf8427e`, `da39a3ee5e6b4b0d3255bfef95601890afd80709`, `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`). Note: no real incident data (S6).

## Out of scope
Click/popover (05), lookups and link building (04), README (06).

## Tests
`tests/extract.test.mjs` (load with `loadNXI(['src/tlds.js','src/extract.js'])`), table-driven, at least 80 cases: each type positive and negative; refanging of every R3 form; boundaries (punctuation, brackets, quotes, line starts and ends); de-duplication and case; grouping order; `classifyIp` for every reserved range plus public neighbours (for example 172.15.255.255 public vs 172.16.0.0 private); `defang` for each type; the sample file's exact expected output as a golden test; a fuzz loop (random bytes, 1,000 iterations) asserting no throw. `node scripts/check.mjs` passes.

## Acceptance criteria
- Pasting `samples/NXI_mixed-sample.txt` in Chromium fills the pane with exactly the golden-test list; Defanged shows `198.51.100[.]7`-style values; Copy all puts that text on the clipboard (paste it back to confirm).
- DevTools Network shows **zero** requests while pasting and toggling (S2).
- A 2 MB paste stays responsive (no long task over about 300 ms in the Performance panel, or note what you measured).
- Tests and gates pass in CI.

## Phase-specific docs
`docs/NXI_ARCHITECTURE.md` (extraction pipeline, IOC model, reserved ranges, TLD snapshot and how to refresh it), CONTRIBUTING (`node scripts/update_tlds.mjs`), THIRD_PARTY_NOTICES (IANA TLD list as data, with its source URL), CHANGELOG, ADR for the long-list strategy. Then the standard close-out checklist.
