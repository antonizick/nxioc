# NXIOC Extractor (NXI)

NXIOC Extractor is a single-page IOC extractor for SOC work that needs **no API key, no build and no install**. Paste any text (alerts, emails, logs, reports) into the left pane. The middle pane lists the IP addresses, domains and file hashes found in it, as raw values or defanged. Click an IOC and a card opens with live enrichment from free, keyless sources, and with launch buttons for VirusTotal and IPinfo. Vanilla HTML, CSS and JavaScript only; no dependencies.

![NXIOC Extractor in the dark Nx theme: memo pane, extracted IOCs and an open card for 8.8.8.8](docs/qa/NXI_phase05-card-ip-8.8.8.8-dark.jpg)

*The dark theme with a card open on `8.8.8.8` (a light theme is one click away; see the Theme toggle). The look follows the Nx theme, [ADR-0013](docs/NXI_DECISIONS.md); the original layout sketch is kept at [`docs/NXI_source-sketch.png`](docs/NXI_source-sketch.png).*

## Quick start
1. Download `nxioc-1.0.0.zip` and unzip it (or clone this repository; build the zip yourself with `node scripts/package.mjs`).
2. Double-click `index.html` (it runs from `file://`), or serve the folder with any static server, for example `python3 -m http.server`.
3. Paste text into the memo pane. Try [`samples/NXI_mixed-sample.txt`](samples/NXI_mixed-sample.txt), which uses documentation ranges and well-known public infrastructure only.

Tested in **Chromium and Brave** only (ADR-0006). Edge and Firefox are not tested.

## Using it
- **Paste.** Extraction runs as you type or paste (debounced, about 150 ms) and never contacts anything. Already-defanged text is understood: `1[.]2[.]3[.]4`, `evil(.)com`, `hxxps://…`, `user[at]example.com`. Your memo text is never rewritten.
- **Extracted IOCs.** Grouped as IPs, Networks (CIDR), Domains and Hashes with counts, in order of first appearance, duplicates removed. IPv4, IPv6, CIDR blocks (`203.0.113.0/24`, `2001:db8::/32`), domains with a real IANA top-level domain, and MD5 / SHA-1 / SHA-256 hashes. Hosts are taken out of URLs and email addresses (a `/24` after a URL host is a path, so `hxxp://203.0.113.45/24` gives the IP). Private and reserved addresses and ranges are listed with a marker and are never looked up. A CIDR row's tooltip gives its size, and ranges wider than /16 (IPv4) or /32 (IPv6) carry a neutral `broad` marker (a size cue, not a verdict).
- **Raw / Defanged / Copy all.** Raw and Defanged switch how the list is shown (Defanged brackets only the last dot, `198.51.100[.]7`; hashes never change). Copy all copies the whole list in the mode shown, one IOC per line. Lookups and launch links always use the raw value.
- **Click an IOC** (or focus it and press Enter) to **copy its value** (in the mode shown) **and open its card**. Esc, the ✕ button, a click elsewhere, a second click on the same row, or scrolling closes the card. See the [user guide](docs/NXI_USER-GUIDE.md) for the card layout and what each state means.
- **Block message.** Tick the checkbox at the start of each IOC you want blocked (or focus the row and press Space). The pane above the list shows the preamble, `SOC please block:`, and how many IOCs are selected. Hover it (or Tab to it) to preview the message; click it (or press Enter) to copy the preamble line followed by the selected IOCs, one per line, in list order and in the mode shown. With nothing ticked it copies nothing. Ticks live in memory only and survive memo edits for IOCs that are still in the list. To change the preamble, edit `PREAMBLE` at the top of `src/app.js` (next to the custom-link settings) and reload; `''` gives a message of IOC lines only (ADR-0019). **Copy all** still copies the whole list.
- **Add IOCs from a card.** A card's **Hostnames** row (IP cards, and a domain's resolved IP), **A records** row (domain cards) and **CIDR** row (the Network section) have an **Add** button that puts their valid values into Extracted IOCs, after the extracted rows of their group. On the CIDR row it adds every range shown, including another source's alternative (for example RDAP's `172.64.0.0/13` and RIPEstat's `172.66.144.0/20`), and the marker names the source (ADR-0022). Added rows are violet with an `added` marker (hover it to see which card they came from) and then work like any other row: click to copy and open their card, tick them for the block message, Raw/Defanged, Copy all. Values already listed are skipped, and the button then reads `Added`. Remove one with its **✕** (or focus it and press **Delete**). They stay while you edit the memo, and are all cleared when you empty the memo or reload. Nothing is stored or sent (ADR-0020).
- **Header toggles.** *Live lookups* (default on), *Sounds* (default off), *Theme* (dark or light). A **custom link button** can be added by setting `CUSTOM_LINK_LABEL` and `CUSTOM_LINK_URL` at the top of `src/app.js`; it stays hidden while the label has fewer than 2 characters or the URL is not an absolute `http(s)` URL (ADR-0018).

## What is live and what is a link-out
A click sends requests **one at a time** (about 250 ms apart, 8 s timeout each), caches the answers in memory for the page session, and silently skips any source that fails. Nothing is requested during extraction or at page load. CORS behaviour below was checked with `Origin: null` (the `file://` case) in Phase 04 (`tests/fixtures/README.md`, Phase Log, 2026-12-15 14:05 CST) and observed in a browser in Phase 05.

| IOC type | Source | Endpoint | What the card shows | Auth | CORS (Phase 04) | If it fails |
|---|---|---|---|---|---|---|
| IP, CIDR | RDAP via rdap.org | `rdap.org/ip/{ip}` or `rdap.org/ip/{network}/{len}` (literal `/`) | Network name, CIDR, range, organisation, ASN, country | none | allowed (`*`), also on the registry it redirects to | Skipped; other Network sources fill in |
| IP, CIDR | RIPEstat | `stat.ripe.net/data/prefix-overview/…` and `…/rir/…&lod=2` | ASN, prefix, holder, RIR, allocation status, country | none | allowed (`*`) | Skipped |
| IP | Shodan InternetDB | `internetdb.shodan.io/{ip}` | Open ports, hostnames, CPEs, tags, CVE count | none | allowed (`*`), also on 404 and 429 | Exposure shows "unavailable from keyless source"; a 404 means "no exposure data" |
| IP | ipinfo | `ipinfo.io/{ip}/json` | City, region, country, holder | none (unauthenticated) | allowed (`*`) | **Rows hidden** on 401, 403 or 429 |
| Domain | Google Public DNS (DoH) | `dns.google/resolve?name={domain}&type=A`, `MX`, `NS` | A, MX and NS records; the first public A record is then looked up as an IP ("Resolves to") | none | allowed (`*`) | Domain section shows what answered |
| Domain | RDAP via rdap.org | `rdap.org/domain/{domain}` | Registrar, creation and expiry dates, age, status, nameservers | none | allowed (`*`) | Skipped |
| Hash | CIRCL hashlookup | `hashlookup.circl.lu/lookup/{md5,sha1,sha256}/{hash}` | Known-file status, filename, source | none | **blocked** for browser pages (ADR-0002) | Hash section shows "unavailable from keyless source" |
| IP, Domain, Hash | VirusTotal | *link-out only* | opens `virustotal.com/gui/ip-address/…`, `/domain/…` or `/file/…` in a new tab | none | n/a | n/a |
| IP | IPinfo | *link-out only* | opens `ipinfo.io/{ip}` in a new tab (the live ipinfo row above is separate) | none | n/a | n/a |
| CIDR | IPinfo | *link-out only*, IPv4 `/8`, `/16`, `/24` only | opens the range report `ipinfo.io/ips/{network}/{len}` | none | n/a | n/a |

A **CIDR** card is network-only: Location (country) and Network from RDAP and RIPEstat, queried with the normalised network (`203.0.113.45/24` → `203.0.113.0/24`). InternetDB and ipinfo are not queried for a range, there is no Exposure section, and the Indicators strip stays gray.

There are **no reputation verdicts or scores** anywhere: VirusTotal needs a key, so the card shows "Reputation checks live on VirusTotal" and a button. The coloured **Indicators** strip is a rule over Shodan InternetDB data only (red for tags such as `tor`, `vpn`, `proxy`, `malware`, `c2`, `compromised`, `doublepulsar` or any CVE; amber for any other tag or 5+ open ports; gray for no signal). It is "indicators, not a verdict" (ADR-0014).

## Known limitations
- **ipinfo is usually rate-limited without a token.** Keyless calls can answer 401 or 429; the ipinfo rows are then hidden (spec §3.1). It answered 200 for `8.8.8.8` during the Phase 04 capture, so this varies. City-level location comes **only** from ipinfo; the other sources give a country at best.
- **Hash cards are mostly empty.** CIRCL hashlookup is CORS-blocked for browser pages (ADR-0002), so a hash card usually shows "unavailable from keyless source" plus the VirusTotal button. DevTools logs a CORS error on each hash click; you can ignore it. Observed in Chromium and Brave in Phase 07 (`AllowOriginMismatch`, [docs/NXI_QA.md](docs/NXI_QA.md)).
- **Shodan InternetDB rate-limits bursts:** HTTP 429 after about 40 quick lookups from one address (`retry-after` about an hour). Exposure then shows "unavailable" and the Indicators strip has less to go on.
- **Some TLDs have no RDAP.** `.de` and some other country-code domains return 404 from rdap.org, so the Domain section shows DNS data only.
- **rdap.org can be slow.** It sometimes takes over 8 s to reach a registry; the RDAP rows are then skipped (seen several times in Phase 05 QA, when the Network section filled from RIPEstat and ipinfo instead). RDAP data quality also varies by registry (some publish no country or event dates).
- **The `pqc` tag is ignored** by the Indicators rule: it only says the host offers post-quantum TLS and is on most modern HTTPS hosts (ADR-0014).
- **Brave Shields** (default settings) blocked nothing in Phase 07: every source answered as in Chromium. Aggressive tracker blocking was not tested.
- **MD5 and SHA-1 VirusTotal links** use the same `/gui/file/{hash}` form as SHA-256; VirusTotal redirects them to the file's SHA-256 report (verified in Phase 07, ADR-0008).
- **Bare file-like names are skipped.** `readme.md` or `evil.zip` in plain prose is not extracted, because `.md` and `.zip` are also top-level domains; written defanged (`evil[.]zip`) or as a URL host they are found (ADR-0012).
- **Input cap:** text beyond 5 MiB is not scanned (a notice appears).
- **Very large pastes stop wrapping.** Above 256 KiB the memo scrolls sideways instead of wrapping lines, because the browser's own layout of a wrapped multi-MB text box can freeze the page for seconds (about 5 s for 2 MiB in Brave). A 2 MiB paste then takes about half a second (ADR-0021).
- **Long or odd API values are shortened on the card:** one value to 200 characters, a list to 50 values or 600 characters with the rest behind "N more" (up to 500), and at most 6 tags in the Indicators strip (ADR-0021).
- **No VirusTotal page for ranges.** A CIDR card has no VirusTotal button; its Reputation block says to open an address from the range instead. IPinfo has range reports only for IPv4 `/8`, `/16` and `/24`, so other ranges (and every IPv6 range) have no launch button at all (checked in Phase 07a, [docs/NXI_QA.md](docs/NXI_QA.md)).
- **Ranges get registry data only.** Shodan InternetDB and ipinfo are not queried for a CIDR (they answer per address), so a range card has no ports, hostnames, tags or city.
- **Browsers:** Chromium and Brave only (tested: Chromium 155, Brave 156, over `file://` and a local server; [docs/NXI_QA.md](docs/NXI_QA.md)).

## Privacy and opsec
- A click sends **only the clicked value** (or, for a domain, its first resolved public IP) to the sources in the table, and only while *Live lookups* is on. The pasted text itself never leaves the page. Requests carry no cookies, no referrer and no custom headers.
- Who sees what: Google Public DNS sees the domain; rdap.org, and the registry it redirects to, see the IP or domain; RIPE NCC (RIPEstat), Shodan (InternetDB), ipinfo and CIRCL see the IP or hash. Their own logging policies apply (see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)). Your IP address is visible to all of them, as with any web request.
- **DNS tip-off risk.** Resolving a domain makes Google's resolvers query that domain's own authoritative nameservers. An adversary who controls those servers can see the lookup. For a sensitive investigation, turn **Live lookups** off: cards then make no request at all and show only the value, type, gray indicators and the launch buttons. Opening a VirusTotal or IPinfo button is a normal navigation to those sites.
- **Nothing is stored** except three preferences in `localStorage` (`nxi.theme`, `nxi.sound`, `nxi.live`). No IOC, no pasted text, no keys, no cookies, no telemetry, no analytics, no third-party scripts, fonts or CDNs. Lookup results live in memory until you close the tab.
- No API keys exist anywhere in the code.

## Development
No install step. `node --test tests/*.test.mjs` runs the tests (Node's built-in `node:test` and `node:vm`); `node scripts/check.mjs` runs the policy gates (no `innerHTML`/`eval`, `fetch` only in `src/lookup.js`, CSP, link attributes). `node scripts/package.mjs` builds the reproducible release zip in `dist/` (the version is `VERSION` in `src/app.js`). `node scripts/smoke_lookup.mjs <ioc>…` runs the real lookup pipeline from Node (uses the network). Architecture: [docs/NXI_ARCHITECTURE.md](docs/NXI_ARCHITECTURE.md). Decisions: [docs/NXI_DECISIONS.md](docs/NXI_DECISIONS.md). Build plan: [NXI_IMPLEMENTATION_PLAN.md](NXI_IMPLEMENTATION_PLAN.md).

## Project
Licence: MIT ([LICENSE](LICENSE), [NOTICE](NOTICE)). Third-party services and data: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Reporting a vulnerability: [SECURITY.md](SECURITY.md). Contributing: [CONTRIBUTING.md](CONTRIBUTING.md). Changes: [CHANGELOG.md](CHANGELOG.md). Walkthrough: [docs/NXI_USER-GUIDE.md](docs/NXI_USER-GUIDE.md).
