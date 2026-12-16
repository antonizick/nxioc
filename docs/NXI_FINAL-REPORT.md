# NXI: NXIOC Extractor 1.0.0, final report

**Released:** 2026-12-15 20:57 CST (phase 08) · **Spec:** [NXI_SPECIFICATION.md](NXI_SPECIFICATION.md) · **Decisions:** [NXI_DECISIONS.md](NXI_DECISIONS.md) (ADR-0001 to ADR-0022) · **QA:** [NXI_QA.md](NXI_QA.md) · **Threat model:** [NXI_THREAT_MODEL.md](NXI_THREAT_MODEL.md)

## What was built
A single-page IOC extractor for SOC work: vanilla HTML, CSS and JavaScript, classic scripts opened from `file://`, no build, no dependencies, no API keys, no telemetry.

- **Extraction** (`src/extract.js`, pure): refangs defanged text; finds IPv4, IPv6, CIDR blocks (ADR-0022), domains with a real IANA TLD (generated snapshot `src/tlds.js`) and MD5 / SHA-1 / SHA-256 hashes; marks private and reserved ranges; dedupes; defangs on the last dot. 2 MiB in about 100 to 150 ms.
- **List and block message**: grouped IPs, Networks (CIDR), Domains, Hashes; Raw / Defanged / Copy all; click copies and opens the card; a checkbox per row builds a block message under an editable `PREAMBLE` (ADR-0019).
- **Popover card** (`src/card.js`): progressive Location, Network and Exposure sections, a Domain section with "Resolves to", a Hash section; an Indicators strip derived only from real signals (no scores); a neutral reputation block; launch buttons in brand colours. **Add** on Hostnames, A records and CIDR rows puts those values into the list as violet, removable rows (ADR-0020, ADR-0022).
- **Lookup engine** (`src/lookup.js`): one global sequential queue, 8 s timeouts, in-memory session cache, silent failure, requests only on a click, "Live lookups" toggle.
- **Look and feel**: the Nx theme (ADR-0013), dark and light, canvas background, reduced-motion support, optional hover sounds (off by default), optional header link button (ADR-0018).
- **Release**: `VERSION = '1.0.0'` shown in the page footer; `scripts/package.mjs` writes a deterministic `dist/nxioc-1.0.0.zip`.

## Live versus link-out
| IOC type | Live in the card (keyless, CORS-enabled) | Link-out |
|---|---|---|
| IPv4 / IPv6 | RDAP (via rdap.org), RIPEstat prefix and RIR, Shodan InternetDB, ipinfo (often rate-limited, then hidden) | VirusTotal, IPinfo |
| CIDR | RDAP and RIPEstat only | IPinfo for IPv4 /8, /16, /24 only; no VirusTotal page exists for a range |
| Domain | Google DNS-over-HTTPS (A, MX, NS), RDAP domain, then the first public A record through the IP pipeline | VirusTotal |
| Hash | CIRCL hashlookup, which is CORS-blocked for browser pages, so usually "unavailable from keyless source" | VirusTotal |

The full per-source table is in the [README](../README.md).

## Deviations from the brief
| Deviation | Why | ADR |
|---|---|---|
| Hash lookups try CIRCL and degrade silently, no proxy | CIRCL sends `Access-Control-Allow-Origin: https://hashlookup.circl.lu` for every origin; observed again in Chromium and Brave | 0002 |
| MD5 and SHA-1 use VirusTotal's `/gui/file/{hash}` | VirusTotal redirects both to the SHA-256 report (verified in Phase 07) | 0008 |
| CSP meta tag with `connect-src https:` | `file://` pages cannot be given a header; enforcement verified by probe in both browsers | 0010 |
| The sketch palette was replaced by the Nx-Bookmarks look | Owner request in Phase 03a | 0013 |
| Card clips hostile values and lists; response bodies over 2,000,000 characters count as failed; the memo stops wrapping above 256 KiB | A worst-case hostile response made a 55,000 px card; a 2 MiB paste took about 5 s to lay out in Brave | 0021 |
| CIDR blocks became an IOC type (not in the brief) | Owner request in Phase 07a; it also fixed a silently dropped `/len` | 0022 |
| Block message, selection, click-to-copy and Add-from-card were added | Owner requests in Phases 06a and 06b | 0019, 0020 |

## Verification evidence
Everything is in [NXI_QA.md](NXI_QA.md): the per-IOC network matrix (status, CORS, timing, rendering) in headless Chromium 155 and Brave 156 over `file://` plus a headed Brave pass with default Shields; zero requests until a click; sequential requests and cache replay; every launch link resolved per IOC type; the CSP probe; performance; keyboard, reduced-motion, 200 % zoom and contrast checks; and §11 for CIDR blocks. Screenshots are in `docs/qa/`. The release zip was checked in Phase 08: two builds give the same SHA-256, `unzip -t` passes, and the unzipped `index.html` loaded from `file://` in Chromium and Brave with 0 requests and no console errors (`scripts/qa_browser.mjs … static --root <unzipped folder>`).

## Tests at release
`node --test tests/*.test.mjs`: **112 pass** (app 17, card 25, cidr 14, extract 16, hostile 10, links 4, lookup 19, shell 7). `node scripts/check.mjs` (policy gates) and `node scripts/contrast.mjs` (WCAG AA) pass; `node scripts/update_tlds.mjs --check` matches IANA 2026121500 (1,435 TLDs); gitleaks over history is clean.

## Known limitations
- Hash cards are mostly empty (CIRCL CORS). ipinfo and Shodan InternetDB rate-limit; rdap.org sometimes exceeds the 8 s timeout; some ccTLDs such as `.de` have no RDAP. Failed sources are skipped silently, by design.
- A CIDR has no VirusTotal button, and an IPinfo button only for IPv4 /8, /16, /24. A range card has registry data only (no ports, hostnames, tags or city).
- Tested in Chromium 155 and Brave 156 only (Edge and Firefox untested); Brave Shields "aggressive" mode untested; no screen-reader pass (none installed; names and roles checked through the accessibility tree).
- Bare file-like names such as `evil.zip` in prose are not extracted (ADR-0012). "Show N more" paging resets on any re-render (ADR-0011, only past 500 rows per group).

## Future work (not done)
"Clear selection" and "clear all added" controls; Add on Nameservers and MX rows (ADR-0019, ADR-0020); a screen-reader pass; GitHub private vulnerability reporting (a repository setting for Nick); a re-check of the IPinfo range-report lengths and of the Shodan terms page.

## Timeline
<!-- phase-timeline:start (generated by scripts/phase_timeline.py; do not edit) -->
<!-- phase-timeline:end -->
