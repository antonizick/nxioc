# NXI: NXIOC Extractor browser QA (Phase 07; CIDR: Phase 07a §11)

**Recorded:** 2026-12-15 18:54 CST (runs 18:42–18:54 CST). **Gate:** review by Nick.
**Spec:** §3.1 deliverables, R6–R9, R15–R18, S1–S6, §4.9 (06a), §4.10 (06b). **Decisions closed here:** ADR-0002 (observed), ADR-0008 (Accepted), ADR-0010 (re-verified); new ADR-0021.

## 1. Setup
| Run | Browser | How | Origin |
|---|---|---|---|
| A | Chromium 155.0.8059.84 Arch Linux (`chromium --version`) | headless, fresh profile, driven over the DevTools protocol by `scripts/qa_browser.mjs` | `file://` |
| B | Brave Browser 156.1.98.60 (`brave --version`; Chrome/156.0.8078.48) | headless, fresh profile (default Shields), same harness | `file://` |
| C | Brave 156 (Chromium 156, `navigator.brave` present), **headed**, Nick's own profile with **default Shields** | Claude in Chrome extension: real keyboard and mouse, Resource Timing | `http://127.0.0.1:8797` (the extension refuses `file://`) |

The harness records every request with the DevTools `Network` domain (URL, redirect hops, status, `Access-Control-Allow-Origin`, failure reason, CORS error, blocked reason, start/end), not a HAR; nothing is committed but the summaries below. Reproduce with `node scripts/qa_browser.mjs <chromium|brave> <matrix|links|static|perf|hostile|a11y>`.

**Input:** `samples/NXI_mixed-sample.txt` pasted into the memo → **25 IOCs** in every run (IP addresses 16, Domains 6, Hashes 3), matching the golden test.
**Picks per type:** IPv4 public `8.8.8.8`; IPv4 reserved `10.20.30.40`; IPv6 public `2001:4860:4860::8888`; domain `example.com`; MD5 `d41d8cd98f00b204e9800998ecf8427e`; SHA-1 `da39a3ee5e6b4b0d3255bfef95601890afd80709`; SHA-256 `e3b0c442…b855` (the empty file); plus the Tor exit `171.25.193.25` for the red strip.

## 2. No request unless an IOC is clicked (S2)
| Step | A Chromium | B Brave | C Brave headed |
|---|---|---|---|
| Page load (fresh profile) | 0 | 0 | 0 third-party (same-origin `favicon.ico` 404 over http only) |
| Paste of the sample | 0 | 0 | 0 |
| Raw/Defanged, theme ×2, Sounds ×2, Copy all, two row ticks, preamble hover + click | 0 | 0 | 0 (ticks, Add, ✕, Delete also 0) |
| `localStorage` afterwards | `nxi.theme`, `nxi.sound` only | same | same keys |

## 3. Network matrix per IOC (time = request duration; all requests strictly sequential)
`ACAO` = `Access-Control-Allow-Origin` on the final response. "Rendered" = the source's state in the cache entry and its card section.

### 3.1 IPv4 public `8.8.8.8` (gray, "2 ports")
| Source | URL (after redirects) | A status / ACAO / ms | B | C | Rendered |
|---|---|---|---|---|---|
| RDAP | `rdap.org/ip/8.8.8.8` → 302 → `rdap.arin.net/registry/ip/8.8.8.8` | 200 / `*` / 662 | 200 / `*` / 470 | 200 / 193 | ok: Network (org, handle, CIDR, range, allocation), country |
| RIPEstat prefix | `stat.ripe.net/data/prefix-overview/data.json?resource=8.8.8.8` | 200 / `*` / 2035 | 200 / `*` / 565 | 200 / 562 | ok: ASN, holder, CIDR |
| RIPEstat RIR | `stat.ripe.net/data/rir/data.json?resource=8.8.8.8&lod=2` | 200 / `*` / 442 | 200 / `*` / 195 | 200 / 195 | ok: RIR, allocation (alt), country |
| InternetDB | `internetdb.shodan.io/8.8.8.8` | 200 / `*` / 164 | 200 / `*` / 114 | 200 / 3 | ok: ports 53, 443; hostnames (Add 2); tags `pqc` |
| ipinfo | `ipinfo.io/8.8.8.8/json` | 200 / `*` / 381 | 200 / `*` / 251 | 200 / 173 | ok: Mountain View, California, US; holder alt |
Card complete in 4.8 s (A), 2.8 s (B). Location 3 rows, Network 9, Exposure 4.

### 3.2 IPv4 reserved `10.20.30.40`
Zero requests in A, B and C. Card note "Private/reserved address (private (RFC 1918)): no public data.", gray "No signals (no lookup made)", VT and IPinfo buttons present (R6).

### 3.3 IPv6 public `2001:4860:4860::8888` (gray, "2 ports")
| Source | URL | A | B | C | Rendered |
|---|---|---|---|---|---|
| RDAP | `rdap.org/ip/2001:4860:4860::8888` → 302 → `rdap.arin.net/registry/ip/…` (literal `:`, ADR-0015) | 200 / `*` / 529 | 200 / `*` / 306 | 200 / 718 | ok |
| RIPEstat prefix | `…prefix-overview…?resource=2001:4860:4860::8888` | 200 / `*` / 215 | 200 / `*` / 144 | 200 / 220 | ok |
| RIPEstat RIR | `…rir…&lod=2` | 200 / `*` / 891 | 200 / `*` / 839 | 200 / 259 | ok |
| InternetDB | `internetdb.shodan.io/2001:4860:4860::8888` | 200 / `*` / 49 | 200 / `*` / 129 | 200 / 257 | ok |
| ipinfo | `ipinfo.io/2001:4860:4860::8888/json` | 200 / `*` / 55 | 200 / `*` / 296 | 200 / 55 | ok |

### 3.4 Domain `example.com` (amber, "cdn · 13 ports")
| Source | URL | A | B | C | Rendered |
|---|---|---|---|---|---|
| DNS A | `dns.google/resolve?name=example.com&type=A` | 200 / `*` / 278 | 200 / `*` / 406 | 200 / 93 | ok: A records (Add 2) |
| DNS MX | `…&type=MX` | 200 / `*` / 124 | 200 / `*` / 354 | 200 / 43 | empty: null MX shown |
| DNS NS | `…&type=NS` | 200 / `*` / 51 | 200 / `*` / 49 | 200 / 7 | ok: Nameservers |
| RDAP domain | `rdap.org/domain/example.com` → 302 → `rdap.verisign.com/com/v1/domain/example.com` | 200 / `*` / 198 | 200 / `*` / 195 | 200 / 138 | ok: registrar, created 1995-08-14 (31 years old), expires 2027-08-13, status |
| Resolved IP `172.66.147.243`: RDAP (→ ARIN), RIPEstat ×2, InternetDB, ipinfo | as in 3.1 | all 200 / `*` (1070, 215, 498, 63, 63) | all 200 / `*` | all 200 | ok: "Resolves to" Location / Network / Exposure |
The first public A record differs from Phase 05's `104.20.23.154`; Google returns both in varying order.

### 3.5 Hashes (MD5, SHA-1, SHA-256): CIRCL hashlookup (ADR-0002 observed)
| Hash | URL | A | B | C | Rendered |
|---|---|---|---|---|---|
| MD5 | `hashlookup.circl.lu/lookup/md5/d41d8…427e` | `net::ERR_FAILED`, CORS `AllowOriginMismatch`, 798 ms | same, 492 ms | failed (status 0), 534 ms | Hash section "unavailable from keyless source", VT button |
| SHA-1 | `…/lookup/sha1/da39…0709` | same, 209 ms | same, 187 ms | failed, 155 ms | same |
| SHA-256 | `…/lookup/sha256/e3b0…b855` | same, 328 ms | same, 417 ms | failed, 168 ms | same |
Console in A and B: "Access to fetch … from origin 'null' has been blocked by CORS policy: The 'Access-Control-Allow-Origin' header has a value 'https://hashlookup.circl.lu' that is not equal to the supplied origin", plus `Failed to load resource: net::ERR_FAILED`. Exactly as predicted in Phase 00 and documented in the README; nothing is thrown to the UI.

### 3.6 Tor exit `171.25.193.25` (red, "tor · self-signed · 3 ports")
RDAP `rdap.org/ip/…` → 302 `rdap.apnic.net` → 301 `rdap.db.ripe.net` 200 / `*` (1380 ms A, 1104 ms B, 802 ms C); RIPEstat ×2, InternetDB, ipinfo all 200 / `*`. Card: Stockholm, SE; AS198093 DFRI; Exposure ports 443, 444, 9101, hostnames (Add 2), tags.

### 3.7 Sequencing and cache
| Check | A | B | C |
|---|---|---|---|
| Overlapping requests (each starts after the previous ends) | 0 | 0 | 0 |
| `NXI.lookup._stats()` after the run | requests 27, maxInFlight 1, cached 8 | same | same |
| First request starts only after the click | yes (0 before) | yes | yes |
| Reopen each card after Esc: new requests | 0 for all 8 | 0 for all 8 | 0 for all 8 |
| Console entries other than the CIRCL CORS lines | 0 | 0 | 0 |

**rdap.org from browsers (Phase 04 note):** every RDAP call answered 302 to the registry (ARIN, Verisign, APNIC → RIPE) and the registry's JSON with `ACAO *`; the Node User-Agent 403 does not affect browsers. **InternetDB 429** was not hit (12 InternetDB calls over the session); Phase 04 recorded it at about 40 quick calls, and the card's handling is covered by the `internetdb-429` fixture tests.

## 4. Launch links per IOC type (S5, ADR-0008)
`href`, `target="_blank"` and `rel="noopener noreferrer"` read from the card in A and B; final URLs from opening each link in C (Brave headed), 18:51–18:53 CST.
| IOC | Button | href | Final URL / page title |
|---|---|---|---|
| `8.8.8.8` | VirusTotal | `https://www.virustotal.com/gui/ip-address/8.8.8.8` | same / "VirusTotal - IP address - 8.8.8.8" |
| `8.8.8.8` | IPinfo | `https://ipinfo.io/8.8.8.8` | same / "8.8.8.8 \| Mountain View, AS15169 … \| IPinfo" |
| `10.20.30.40` | VirusTotal | `…/gui/ip-address/10.20.30.40` | same / "VirusTotal - IP address - 10.20.30.40" |
| `10.20.30.40` | IPinfo | `https://ipinfo.io/10.20.30.40` | same / "Private IP address (RFC 1918)" |
| `2001:4860:4860::8888` | VirusTotal | `…/gui/ip-address/2001:4860:4860::8888` | same / "VirusTotal - IP address - 2001:4860:4860::8888" |
| `2001:4860:4860::8888` | IPinfo | `https://ipinfo.io/2001:4860:4860::8888` | same / "… Mountain View, AS15169 …" |
| `example.com` | VirusTotal (no IPinfo, by design) | `…/gui/domain/example.com` | same / "VirusTotal - Domain - example.com" |
| MD5 `d41d8…427e` | VirusTotal | `…/gui/file/d41d8cd98f00b204e9800998ecf8427e` | **redirects to** `…/gui/file/e3b0c442…b855` / "VirusTotal - File - e3b0…" (file report) |
| SHA-1 `da39…0709` | VirusTotal | `…/gui/file/da39a3ee5e6b4b0d3255bfef95601890afd80709` | **redirects to** `…/gui/file/e3b0c442…b855` (file report) |
| SHA-256 `e3b0…b855` | VirusTotal | `…/gui/file/e3b0c442…b855` | same (file report) |
| `171.25.193.25` | VirusTotal / IPinfo | `…/gui/ip-address/171.25.193.25` / `https://ipinfo.io/171.25.193.25` | same / "… Stockholm, AS198093 …" |
A real mouse click on the example.com card's VirusTotal button in C opened a new tab on `…/gui/domain/example.com` with `window.opener === null` and `document.referrer === ""`. **ADR-0008 Accepted.**

## 5. Brave Shields (ADR-0006)
Default Shields (headless B with a fresh profile, and Nick's headed profile C) blocked **nothing**: every keyless source returned the same status, ACAO and data as Chromium, and the launch pages loaded. The only failure in Brave is CIRCL's CORS mismatch, identical in Chromium. Not tested: Shields set to "aggressive" tracker blocking (a user setting).

## 6. Security checks (static review, CSP)
- `node scripts/check.mjs`: 7/7 ok. Greps over `src/*.js` and `index.html`: no `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval(`, `new Function`, `javascript:`, no `on*=` attribute in `index.html`; three `target = '_blank'` assignments (`card.js` launch and source links, `app.js` header link), each followed by `rel = 'noopener noreferrer'`; `fetch` only in `src/lookup.js`.
- **CSP effective (ADR-0010 re-verified):** a scratch copy of `index.html` with an inline `<script>`, an `<img onerror=…>` handler and `<script src="https://example.com/x.js">`, in A and B: none ran (`window.__inline` and `__handler` unset), `securitypolicyviolation` fired for `script-src-elem` (inline), `script-src-attr` (inline) and `script-src-elem https://example.com/x.js`, the remote script was blocked by `csp` before any connection, and the app itself still loaded. In C the CSP also blocked a QA helper's `fetch` to `http://127.0.0.1` (`connect-src https:`).
- **Hostile responses** (stubbed `fetch`, A and B): RDAP vcard `fn` holding `<img src=x onerror=…><script>…</script>` plus 5,000 characters, the same markup in RIPEstat, RIR and ipinfo fields, InternetDB with 10,000 ports, 300 CPEs, 50 tags and markup hostnames, a JSON body with `"__proto__"` and `"constructor"` keys. Result: no script ran (`window.__pwned` unset), no `<img>` element, `Object.prototype` untouched, markup shown as text, card rendered in 1.5–1.6 s. **Before the Phase 07 fix** the card was 55,257 px tall with a 58,892-character row and a 50-tag indicators line; **after** (ADR-0021) values are clipped to 200 characters, lists show at most 50 values or 600 characters inline, up to 500 behind "N more" and a count beyond that, the strip shows 6 tags then "+44 more tags · 1 CVE · 10000 ports", and the card scrolls 2,799 px inside its 797 px max height (worst case, every field hostile). Only `dns.google` is offered by Add.
- **Hostile paste:** IOC-looking strings inside `<img onerror>`, `<script>`, `javascript:` and `data:` URLs extract only the validated values; tests in `tests/hostile.test.mjs`.

## 7. Performance (R7)
2 MiB generated mixed text (same generator as the unit test, 316 IOCs), pasted with a synchronous `input` event; "list" = paste to `#iocs[data-count]` set, "painted" = two frames later; long tasks from a `PerformanceObserver`, frames forced by the running canvas. Three runs each.
| Build | Browser | Paste → list (ms) | Paste → painted (ms) | Long tasks (ms) |
|---|---|---|---|---|
| `main` before Phase 07 (memo soft-wraps) | Chromium | 697–915 | 916–1150 | **509–711**, 177–193, 53 |
| `main` before Phase 07 | Brave | 5057–5361 | 5276–5580 | **4873–5174**, 164–178 |
| memo `wrap="off"` forced | Chromium | 432–616 | 649–827 | 257–420, 150–178 |
| **Phase 07 (adaptive wrap, ADR-0021)** | Chromium | 502–631 | 720–850 | **342–418**, 150–196 |
| **Phase 07** | Brave | 547–799 | 902–1163 | **383–488**, 142–288, 167–189 |
`extract()` in the page, 2 MiB, 5 runs: Chromium 282 (cold), 108–117 ms; Brave 158–283 (cold), 94–109 ms. Node v26.8.1 (`node --test tests/extract.test.mjs`): median under the 250 ms budget (passes). **R7 met:** extraction is 94–117 ms warm (< 250 ms). The remaining 340–490 ms task is the browser laying out 2 MiB of text in the textarea, not our code; unwrapped it is 30–40 % cheaper in Chromium and **about 10× cheaper in Brave**. Rows render paged (ADR-0011), so the list itself never freezes the page.

## 8. Accessibility
- **Keyboard only (C, real key presses):** Tab order Live lookups → Sounds → Theme → memo → preamble pane → rows (8.8.8.8, 10.20.30.40, example.com) → Raw → Defanged → Copy all; every stop shows the focus ring (solid outline). Space on a row ticked it (no card, no request); Enter copied and opened the card with focus on the dialog; Tab cycled close → Copy → Add → VirusTotal → IPinfo → close (trap works); Esc closed and returned focus to the row (now `is-selected`). The preamble's accessible name updated to "Copy block message: SOC please block:, 1 IOC".
- **06b items (C):** Enter on the card's Add (focused via Tab) added `dns.google` and `indus.capgemini.com`; focus stayed on the button, now `Added` with `aria-disabled="true"` and the name "All 2 hostnames are already in Extracted IOCs"; card stayed open; status "Added 2 IOCs from 8.8.8.8"; heading "Domains (3, 2 added)"; each added row's marker reads "added (Added from the 8.8.8.8 card (Hostnames))"; ✕ has `tabIndex -1`. Esc returned focus to the re-rendered 8.8.8.8 row. Delete on a focused added row removed it, status "Removed dns.google", focus moved to the next row. Zero requests for Add, ✕ and Delete.
- **Dialog semantics:** `role="dialog"`, `aria-labelledby` the value heading; sections loading carry `aria-busy` and off-screen "Loading"; `#status` is `role="status"` `aria-live="polite"`; toggles carry `aria-pressed`.
- **Reduced motion (DevTools emulation, A and B):** card `animation-name: none`, `transition-duration: 0s`, row transitions `0s`, background canvas `display: none`.
- **Zoom 200 % (700 × 450 CSS px viewport, A and B):** single column (`grid-template-columns: 653px`), no horizontal scroll; memo, preamble, list, Copy all and Live lookups all visible. At 100 % (1400 × 900): three columns `596px 596px 144px`.
- **Contrast (`node scripts/contrast.mjs`):** every pair passes; lowest normal text 4.51:1 (light muted on selected), lowest large text 4.28:1 (IPinfo label, AA large), added rows 4.80–8.77:1, selected rows 4.51–12.72:1.
- **Not done:** a screen-reader pass (no screen reader is installed on the reference machine); names and roles were checked through the accessibility tree instead.

## 9. Visual pass
- `docs/qa/NXI_phase07-brave-headed-dark-tor.jpg`: Brave headed, dark, three columns; Tor card (red strip), two selected rows, a violet added row.
- `docs/qa/NXI_phase07-brave-headed-light-domain-defanged.jpg`: light theme, Defanged, example.com card with "Resolves to" and amber strip.
- `docs/qa/NXI_phase07-chromium-file-layout-light.png`: Chromium over `file://`, three-column layout at 1400 × 900 (headless; the extension only drives Brave).

## 10. Result
All §3.1 deliverables hold in both browsers: the keyless endpoints return and render (CIRCL fails exactly as documented), requests start only on click, run one at a time and replay from cache, and every launch link resolves to the right VirusTotal or IPinfo page for its type.

## 11. CIDR blocks (Phase 07a, ADR-0022, spec §4.12)
**Recorded:** 2026-12-15 19:44 CST (runs 19:37–19:42 CST). Runs **A** (Chromium 155.0.8059.84) and **B** (Brave 156, Chrome/156.0.8078.48), headless over `file://`, fresh profiles, default Shields, same harness. **Gate:** review by Nick.
Reproduce: `node scripts/qa_browser.mjs <chromium|brave> matrix --iocs 8.8.8.0/24,198.51.100.0/24,8.8.8.8`, `… links --iocs 8.8.8.0/24,8.8.0.0/16,8.0.0.0/8,172.64.0.0/13,2001:4860::/32`, `… static`, `… cidr [--shots docs/qa]`.

### 11.1 No request unless clicked; list
| Step | A | B |
|---|---|---|
| Page load | 0 | 0 |
| Paste of the sample (now with `198.51.100.0/24`) plus the QA line | 0 | 0 |
| Raw/Defanged, theme, Sounds, Copy all, ticks, preamble (`static`) | 0 | 0 |
| **Add** on the 8.8.8.8 card's CIDR row (`cidr`) | **0** | **0** |

The sample gives **26 IOCs** (IP addresses 16, Networks (CIDR) 1, Domains 6, Hashes 3), as the golden test expects; with the QA line appended, 27 rows. The `cidr` scenario pastes `block 203.0.113.0/24, the wide range 172.64.0.0/13 and the host 8.8.8.8 … hxxp://198.51.100.45/24 … 10/12/2024` and lists IP addresses `8.8.8.8`, `198.51.100.45` (the URL path kept the bare IP; the date gave nothing) and Networks (CIDR) `203.0.113.0/24` (title "/24 · 256 addresses", private/reserved marker) and `172.64.0.0/13` (`broad` marker, title "/13 · 524,288 addresses"; dashed border and text in the muted colour, rgb(149, 159, 184) in dark). No console messages in either browser.

### 11.2 Add on the CIDR row (A and B identical)
On the 8.8.8.8 card the Network section's CIDR row reads `8.8.8.0/24` with an **Add** button (accessible name "Add 1 CIDR block to Extracted IOCs"); RDAP and RIPEstat agree, so there is no alternative. A trusted click on Add: **0 requests**; the card stays open on 8.8.8.8; the button reads **Added**; the list shows `8.8.8.0/24` under "Networks (CIDR) (3, 1 added)" with class `is-added`, chip `CIDR`, violet value (rgb(201, 162, 255)) and the marker title "Added from the 8.8.8.8 card (CIDR, RDAP)"; status "Added 1 IOC from 8.8.8.8". Ticking `8.8.8.0/24`, `203.0.113.0/24`, `172.64.0.0/13` and `8.8.8.8` in Defanged mode gives the block message `SOC please block:` / `8.8.8[.]8` / `203.0.113[.]0/24` / `172.64.0[.]0/13` / `8.8.8[.]0/24` (IP before CIDRs, list order); Copy all lists IPs, then the three CIDRs. A disagreeing row (RDAP `172.64.0.0/13`, RIPEstat `172.66.144.0/20` for Cloudflare's `172.66.147.243`) is pinned by `tests/cidr.test.mjs` on captured fixtures: Add takes both, each naming its source.

### 11.3 CIDR card network matrix (`8.8.8.0/24`; sequential, 0 overlaps)
| Source | URL | A status / ACAO / ms | B status / ACAO / ms | Rendered |
|---|---|---|---|---|
| RDAP | `https://rdap.org/ip/8.8.8.0/24` → 302 → `rdap.arin.net/registry/ip/8.8.8.0/24` | 200 / `*` / 5,697 | 200 / `*` / 336 | Network: org, handle, net name, CIDR, range, allocation |
| RIPEstat prefix | `…/prefix-overview/data.json?resource=8.8.8.0/24` | 200 / `*` / 478 | 200 / `*` / 417 | ASN, holder, CIDR |
| RIPEstat RIR | `…/rir/data.json?resource=8.8.8.0/24&lod=2` | 200 / `*` / 219 | 200 / `*` / 216 | RIR, allocation; Location: country (US) |

No InternetDB or ipinfo request. Card: title follows Defanged (`8.8.8[.]0/24`), chip `CIDR`, Indicators gray "No signals", sections Location (Country only) and Network (ASN, Holder, Organisation, Net name, Handle, CIDR with its button reading "Added", Range, RIR, Allocation), Reputation "No reputation page for ranges; open an address from the range instead", one launch button **IPinfo** → `https://ipinfo.io/ips/8.8.8.0/24`. Reopen from cache: 0 requests in both. The `/13` card (`172.64.0.0/13`: three requests, 200 and `*` each, literal `/`) has **no launch button and no footer**; the card ends with the Reputation block. **Reserved** `198.51.100.0/24`: 0 requests, note "Private/reserved range (documentation): no public data." `8.8.8.8` in the same run behaved as in §3.1 (five sources, 200 / `*`). rdap.org once answered 524 for `2001:4860::/32` (19:32 CST, curl) and 200 via ARIN at 19:42 CST; RIPEstat answered 200 for it; a slow or failing rdap.org is the existing limitation (R9).

### 11.4 Launch pages for ranges
VirusTotal has no range page: no VT button for a CIDR. IPinfo's range report `https://ipinfo.io/ips/<network>/<len>`, opened in a new tab for 10 s (`links`), final URL and title, identical in A and B:
| Range | Final URL | Title |
|---|---|---|
| `8.8.8.0/24` | `https://ipinfo.io/ips/8.8.8.0/24` | 8.8.8.0/24 IP range details \| IPinfo |
| `8.8.0.0/16` | `https://ipinfo.io/ips/8.8.0.0/16` | 8.8.0.0/16 IP range details \| IPinfo |
| `8.0.0.0/8` | `https://ipinfo.io/ips/8.0.0.0/8` | 8.0.0.0/8 IP range details \| IPinfo |

Probe with curl (19:38–19:40 CST) to find which ranges have a page: **200** for `/8`, `/16` and `/24` on octet boundaries (`8.0.0.0/8`, `8.8.0.0/16`, `172.66.0.0/16`, `193.0.0.0/16`, `1.1.1.0/24`, `8.8.4.0/24`, `9.9.9.0/24`, `45.33.32.0/24`, `171.25.193.0/24`, `172.66.147.0/24`, `193.0.6.0/24`, `203.0.113.0/24`; `8.8.8.77/24` redirects to `8.8.8.0/24`); **404 with the IPinfo home page** for `/12`, `/13`, `/17`, `/20`, `/21`, `/23`, `/25` and every IPv6 prefix (`2001:4860::/32`, `2001:4860::/48`, `2001:4860:4860::/48`; in the browsers the IPv6 tab's title was "IP Data Intelligence for Developers & Enterprises | IPinfo"). Hence `NXI.links.ipinfo` links IPv4 `/8`, `/16`, `/24` only (ADR-0022 addendum).

### 11.5 Screenshots (Chromium, 1400 × 900, `cidr --shots docs/qa`)
- `docs/qa/NXI_phase07a-card-cidr-add-before-dark.jpg`: 8.8.8.8 card, CIDR row with **Add**.
- `docs/qa/NXI_phase07a-card-cidr-added-dark.jpg`: after Add: button **Added**, card open, the violet added row behind it.
- `docs/qa/NXI_phase07a-list-cidr-group-dark.jpg` and `…-light.jpg`: the Networks (CIDR) group with the reserved, broad and added rows ticked, Defanged.
- `docs/qa/NXI_phase07a-card-cidr-light-defanged.jpg`: the network-only CIDR card with the IPinfo range button.
- `docs/qa/NXI_phase07a-card-cidr-no-launch-light.jpg`: the `/13` card without launch buttons.


## 12. Auto-research (Phase 08a, ADR-0024, spec §4.13)
**Recorded:** 2026-12-23 09:15 CST (runs 09:00–09:15 CST). Runs **A** (Chromium 159.0.8154.112) and **B** (Brave 159.1.101.67, Chrome/159.0.8154.113), headless over `file://`, fresh profiles (so Auto-research starts **on**, from `AUTO_RESEARCH_DEFAULT`), default Shields. The `auto` scenario runs a scratch copy of the app whose only change is `AUTO_RESEARCH_DELAY_MS`. **Gate:** review by Nick.
Reproduce: `node scripts/qa_browser.mjs <chromium|brave> auto [--shots docs/qa]` (sample, 1500 ms) and `… auto --delay 5000 --iocs 8.8.8.8,1.1.1.1,example.com,9.9.9.9` (real delay). Every other scenario now presets `nxi.auto=false`, so they keep measuring click-only (1.0.0) behaviour.

### 12.1 (a) Background run over the sample (delay 1500 ms)
| Check | A | B |
|---|---|---|
| Eligible IOCs researched (5 IPs, 6 domains; CIDR `198.51.100.0/24` is reserved) | 11/11 | 11/11 |
| First request after the paste (settle 1000 ms + 150 ms debounce) | 1196 ms | 1198 ms |
| Requests in flight at once (max) / overlap between requests | 1 / 0 ms | 1 / 0 ms |
| Smallest gap between one background IOC's last response and the next one's first request | **1501 ms** | **1503 ms** |
| Requests per IOC (IP 5; domain 4 + 5 for its resolved IP; NXDOMAIN domains 4) | each source once | each source once |
| CIRCL (hash) requests / requests for the 12 reserved values | 0 / 0 | 0 / 0 |
| Progress cue seen | `0/11` … `10/11`, then hidden | same |
| Console | 3 network errors: RDAP 400/404 for the fictional `*.example.org/.net` subdomains (expected) | none |

### 12.2 (b) (c) Clicks
| Check | A | B |
|---|---|---|
| (b) Click on `8.8.8.8` after it was researched: card open, loading sections, new requests | open, 0, **0** | open, 0, **0** |
| (c) Click on `cdn.evil.example.net` (last, unreached) while `1.1.1.1` waited: its 4 requests came next | yes (next 4) | yes (next 4) |
| After the click the background resumed with `1.1.1.1` (the delay had already passed) and never researched the clicked IOC again | yes | yes |

### 12.3 (d) (e) (f) Off, reload, Live off
| Check | A | B |
|---|---|---|
| Toggle off: `aria-pressed=false`, `nxi.auto=false`, notice = 1.0.0 text, cue hidden | yes | yes |
| (e) Reload: still off (`aria-pressed=false`, empty box) | yes | yes |
| (d) Paste with Auto-research off, then wait 4 s: requests | **0** | **0** |
| (f) Live lookups off with a background request in flight: that request | `net::ERR_ABORTED` (RIPEstat prefix) | `net::ERR_ABORTED` (ipinfo) |
| (f) Requests after Live off (waited 5 s) / status | **0** / inactive, cache empty | **0** / inactive, cache empty |
| (f) Control while Live is off | `aria-disabled=true`, dashed and muted, state kept (on); notice "Live lookups are off: nothing leaves this page." | same |
| `static` scenario (Auto off preset): requests on load / paste / interactions; CSP probe | 0 / 0 / 0; inline script, handler and remote script blocked | same |
| `localStorage` after `static` | `nxi.theme`, `nxi.sound`, `nxi.auto` | same |

### 12.4 Real delay (5000 ms, 4 IOCs)
Run before the final checkbox-cue CSS change, which touched only the look.
| IOC (in order) | A gap after previous | B gap after previous |
|---|---|---|
| `8.8.8.8` (first request after paste) | 1171 ms | 1173 ms |
| `1.1.1.1` | 5005 ms | 5002 ms |
| `9.9.9.9` | 5003 ms | 5003 ms |
| `example.com` (+ its resolved IP, 9 requests) | 5007 ms | 5005 ms |
Both: 0 overlap, max 1 in flight, 0 CIRCL, (b) 0 new requests on the researched card, (d) 0 on paste with it off, (f) the request in flight aborted and 0 after. Some IOCs took 9–15 s because one source (ipinfo or rdap.org) ran into the 8 s timeout; the next IOC still waited the full delay after the timeout.

### 12.5 Rate-limit pause
Not exercised against the live service on purpose (no deliberate InternetDB burn). Covered by `tests/autoresearch.test.mjs` with a stubbed InternetDB 429 (pauses, stays paused for a new list, clicks still work, the cue reads "paused: Shodan rate limit" and the status line announces it once) and an ipinfo 429 (no pause). No 429 occurred in any run above (about 30 InternetDB requests over 25 minutes from two browsers).

### 12.6 Screenshots (Chromium, 1400 × 900, `auto --shots docs/qa`; the theme is in the file name)
- `docs/qa/NXI_phase08a-control-on-idle-light.jpg`: fresh browser, Auto-research ticked (accent box with ✓), the Auto-on notice.
- `docs/qa/NXI_phase08a-progress-cue-light.jpg`: the run in progress, cue `1/11`.
- `docs/qa/NXI_phase08a-card-instant-light.jpg`: the `8.8.8.8` card opened from the cache, complete on first paint.
- `docs/qa/NXI_phase08a-control-off-light.jpg` and `…-control-off-dark.jpg`: unticked (empty box), the 1.0.0 notice.
- `docs/qa/NXI_phase08a-control-on-dark.jpg`: ticked again in dark, cue `0/11`.
- `docs/qa/NXI_phase08a-control-disabled-live-off-light.jpg`: Live lookups off: the control dashed and muted, still ticked, the Live-off notice.

## 13. AbuseIPDB launch pages (Phase 08b, 2026-12-23 09:34 CST)
Browser: Chrome 159 driven through Claude in Chrome (headed, normal profile). curl gets a Cloudflare 403; the browser's check passed by itself. Headless Chromium and Brave (`qa_browser.mjs links`) get title "AbuseIPDB - Error", so those cannot verify this page; **Brave headed is still to be clicked through by Nick.**
| URL | Final URL | Title / result |
|---|---|---|
| `/check/8.8.8.8` | same | 8.8.8.8 \| Google LLC \| AbuseIPDB |
| `/check/2001:4860:4860::8888` | same | 2001:4860:4860::8888 \| Google LLC \| AbuseIPDB |
| `/check/example.com` | `/check/104.20.23.154` | 104.20.23.154 \| Cloudflare, Inc. \| AbuseIPDB (resolved address) |
| `/check-block/8.8.8.0/24` | same | 8.8.8.0/24 \| AbuseIPDB (3 reported IPs) |
| IPv4 `/25` `/26` `/27` `/28` `/29` `/30` `/31` | same | block report |
| IPv4 `/8` `/16` `/17` `/20` `/23` | `/` | home page: no button |
| IPv4 `/32`, IPv6 `/128` | `/check/<ip>` | redirect: not a CIDR length we emit |
| IPv6 `/52` `/56` `/64` `/96` `/120` `/127` | same | block report |
| IPv6 `/48` `/49` `/55` | `/` | home page: no button |
Logo colours: `/img/abuseipdb-logo.svg` fills `#f00` (mark) and `#4d4d4d`, read 2026-12-23 09:34 CST.


Footer check (`node scripts/qa_browser.mjs chromium abuse --shots docs/qa`, Live lookups off, 0 network requests, 0 to abuseipdb.com): 8.8.8.8 → VirusTotal, IPinfo, AbuseIPDB; example.com → VirusTotal, AbuseIPDB; 203.0.113.0/24 → IPinfo, AbuseIPDB (reputation text "…on AbuseIPDB"); 172.64.0.0/13 → no footer, range text; hash → VirusTotal only. All links `_blank`, `noopener noreferrer`.
Screenshots: `docs/qa/NXI_phase08b-card-footer-ip-light.jpg`, `…-ip-dark.jpg`, `…-cidr-light.jpg`.

## 14. Research buttons on every row (Phase 08c, 2026-12-23 10:03 CST)
Run: `node scripts/qa_browser.mjs <chromium|brave> rows --shots <dir>` and `… rowperf [--root <checkout>]`, `file://`, headless, 1400 × 900, Auto-research off, Live lookups off for the click checks. Browsers: Chromium 159.0.8154.112, Brave (Chrome/159.0.8154.113). Paste: the golden sample plus a 73-character domain, and one added row (`one.one.one.one` from 1.1.1.1, Hostnames).

| Check | Chromium | Brave |
|---|---|---|
| 28 rows: row buttons = `NXI.card.buildModel(…).launch` (ids, order, hrefs), group last, `_blank` + `noopener noreferrer`, `tabIndex -1` | 0 mismatches | 0 mismatches |
| Labels by type | IPv4/IPv6 `VT · IPinfo · AbuseIPDB`; domain `VT · AbuseIPDB`; MD5/SHA-1/SHA-256 `VT`; `198.51.100.0/24` `IPinfo · AbuseIPDB` | same |
| Defanged: row text `8.8.8[.]8`, hrefs | raw `…/ip-address/8.8.8.8`, `ipinfo.io/8.8.8.8`, `…/check/8.8.8.8` | same |
| Alignment (each site's button at one x range; one right edge) at 1400 / 1280 / 860 px | aligned, right edge 1186 / 1066 / 791 px | aligned, same px |
| Horizontal scroll (IOC pane, page) | none at any width | none |
| Tab stops in the list | 28 rows, 0 of 69 row links | same |
| Left-click **VT** on 8.8.8.8 with its card open | new tab `https://www.virustotal.com/gui/ip-address/8.8.8.8`, `window.opener === null`, referrer empty; 0 page requests; 0 clipboard writes; card still open on 8.8.8.8; selection 0 → 0 | same |
| Middle-click **AbuseIPDB** on 8.8.8.8 | new tab `…/check/8.8.8.8`, opener null; 0 requests, 0 copies, card open | same |
| Console | empty | empty |
| Regression: `static` (0 requests on load, paste, interactions; CSP), `a11y` (reduced motion, 200 % zoom, no horizontal scroll), `hostile` | pass | not re-run (unchanged code paths) |

Contrast (`node scripts/contrast.mjs`): label `--text` on `--panel`, `--accent-soft`, `--selected`, `--added-soft` lowest 10.43:1; `--muted` border on the same fills lowest 4.51:1. Stripes (report only): VT 1.88–2.42:1 dark, 5.51–6.80:1 light; IPinfo 3.70–4.77:1 dark, 2.80–3.46:1 light; AbuseIPDB 3.20–4.12:1 dark, 3.24–4.00:1 light (ADR-0026 addendum #4).

Render timings (`rowperf`, `IocList.show` from an empty list, median of 7; "painted" is to the second animation frame, so it moves in 16.7 ms steps). Before = `main` at 1109d84 (no row buttons):

| Case | Chromium before | Chromium after | Brave before (4 runs) | Brave after (4 runs) |
|---|---|---|---|---|
| Golden sample, 26 rows (65 buttons) | 6.0 ms / 66.7 ms | 5.2 ms / 66.7 ms | 6.9 ms / 66.7 ms | 8.8 ms / 66.8 ms |
| 500-row IP group (1,500 buttons) | 74.7 ms / 132.9 ms | 50.8 ms / 136.6 ms | 36.6–79.1 ms / 77–149 ms (median ≈ 84) | 43.6–60.4 ms / 69–114 ms (median ≈ 88) |
| Without `content-visibility` (first build) | | 140 ms / 238 ms | | |

2 MiB paste (`perf`, 316 rows rendered, 3 runs): Chromium before 435–510 ms to list / 642–726 ms painted, longest task 293–303 ms; after 424–488 / 636–703 ms, 292–340 ms. Brave before 570–704 / 927–1059 ms, 421–551 ms; after 601–632 / 1042–1069 ms, 438–474 ms. Within the 20 % budget.

Screenshots (Chromium): `docs/qa/NXI_phase08c-list-row-buttons-dark.jpg`, `…-list-row-buttons-light.jpg`, `…-list-row-buttons-selected-added-dark.jpg` (ticked 8.8.8.8 and an added row), `…-list-row-buttons-added-light.jpg` (domains with the long name, the added row's ✕ before the buttons, hashes with VT only), `…-list-1280px-light.jpg`, `…-narrow-860px-light.jpg`.
Not checked here: a headed click-through in Brave and a screen-reader pass (the links carry `aria-label`s; see §8). Gate: Nick reviews the layout in both themes.
