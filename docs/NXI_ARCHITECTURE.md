# NXI Architecture

*Skeleton from Phase 01; later phases fill the marked sections.*

## Overview
A single page (`index.html`) with a memo pane, an extracted-IOC pane and the Raw / Defanged / Copy all buttons. Clicking an IOC opens a popover card enriched from keyless, CORS-enabled sources. Classic scripts sharing `globalThis.NXI`; no build, no dependencies (ADR-0007).

**Load order** (`index.html`, all `defer`): `tlds → extract → links → lookup → card → audio → app → fx`. Each file is an IIFE that attaches its namespace to `globalThis.NXI` (`NXI.TLDS`, `NXI.extract`, `NXI.links`, `NXI.lookup`, `NXI.card`, `NXI.audio`, `NXI.fx`); only `app.js` and `fx.js` touch the DOM at load, and only when their elements exist. As of Phase 04, `tlds.js`, `extract.js`, `links.js`, `lookup.js` and `app.js` are complete; `card.js` and `audio.js` are filled in by Phase 05.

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

**IOC model.** `{ value, type: 'ipv4'|'ipv6'|'cidr'|'domain'|'md5'|'sha1'|'sha256', reserved?: string }` (`cidr` since Phase 07a, see "CIDR blocks" below). `value` is the raw (refanged, lower-cased except IPv4) form used for lookups and links; `reserved` is the `classifyIp` label. `extract` returns `{ ips, cidrs, domains, hashes, total, truncated }`.

**Other exports.** `refang(text)`, `classifyIp(value)` (label or `null`; Phase 04 uses it to skip lookups), `defang(iocOrValue[, type])` (R2: last `.` → `[.]`, IPv6 last `:` → `[:]`, hashes unchanged), `format(result, mode)` (Copy all text: one per line, IPs then domains then hashes), `isIPv4`, `isIPv6`, `isDomain`, `hashType`, `MAX_INPUT`.

**Reserved ranges (R6 + ADR-0012 #6).** IPv4: 0.0.0.0 unspecified, 0.0.0.0/8 this network, 10/8, 172.16/12, 192.168/16 private (RFC 1918), 100.64/10 CGNAT, 127/8 loopback, 169.254/16 link-local, 192.0.0/24 IETF protocol assignments, 192.0.2/24, 198.51.100/24, 203.0.113/24 documentation, 198.18/15 benchmarking, 224/4 multicast, 240/4 reserved, 255.255.255.255 broadcast. IPv6: `::` unspecified, `::1` loopback, `::ffff:0:0/96` IPv4-mapped, fc00::/7 unique local, fe80::/10 link-local, fec0::/10 site-local (deprecated), ff00::/8 multicast, 2001:db8::/32 documentation.

**TLD snapshot.** `src/tlds.js` is generated by `node scripts/update_tlds.mjs` from `https://data.iana.org/TLD/tlds-alpha-by-domain.txt` (lower-cased, comments dropped, IDNs kept as punycode; the header records IANA's version line). `node scripts/update_tlds.mjs --check` exits 1 when the committed file differs from a fresh fetch. It needs network, so CI does not run it; refresh it by hand before a release.

**Performance (R7).** Node, 2 MiB generated mixed text: median of 5 about 97 ms (was 227 ms with a regex tokenizer; see the Phase 03 log). Chromium and Brave over `file://`: extraction plus list rendering for a 2 MiB paste with about 27,000 IOCs takes 127–156 ms; the browser's own rendering of 2 MiB in the memo `textarea` adds one 380–770 ms task (measured in Phase 03a once frames were forced; Phase 03's headless runs missed it). Phase 07 decides on a mitigation (for example `wrap="off"`). Pathological 2 MiB inputs (`[.]` repeated, one huge dotted or colon token, all hex) take 25–125 ms.

## IOC list (Phase 03)
`app.js` renders `#iocs`: for each non-empty group a `section.ioc-group` with `h3` "IP addresses (N)" / "Domains (N)" / "Hashes (N)" and a `ul.ioc-list` of rows `<li class="ioc" tabindex="0" data-value data-type [data-reserved]>` holding `span.ioc-value` (monospace, Raw or Defanged), `span.chip` (IPv4, IPv6, domain, MD5, SHA-1, SHA-256) and, for reserved IPs, `span.marker` "private/reserved" with the label as `title`. Each row also carries its IOC object as the expando `row.nxiIoc`. First 500 rows per group, then "Show N more" (ADR-0011). `#iocs-empty` is the empty state. The list scrolls inside the pane (`.ioc-pane` height capped to the viewport).
- **Raw/Defanged** rewrite `span.ioc-value` text of rendered rows in place; nothing is re-extracted.
- **Copy all** copies `NXI.extract.format(result, mode)` (all IOCs, not just rendered rows) with `navigator.clipboard.writeText`; if that is missing or rejects, a temporary off-screen `textarea` plus `document.execCommand('copy')` (focus restored). Both paths verified in Chromium and Brave over `file://`.
- **Status.** `#status` (`role="status"`, polite) announces "N IOCs found" when the count changes and "Copied N IOCs (mode)". `#iocs` itself is no longer an `aria-live` region (a long list read aloud on every keystroke is noise).
- `NXI.app` exposes `copyText(text, env)` and `fallbackCopy(text, doc)` for tests (plus the Phase 06a block-message helpers below); `app.js` only initialises when `#memo` exists, so it loads in `node:vm`.

## Launch links (Phase 04)
`src/links.js` → `NXI.links`, pure. `vt(ioc)` → `https://www.virustotal.com/gui/ip-address/{ip}` (IPv4 and IPv6), `…/gui/domain/{domain}`, `…/gui/file/{hash}` for MD5, SHA-1 and SHA-256 (ADR-0008, Proposed until Phase 07), `null` for anything else. `ipinfo(ioc)` → `https://ipinfo.io/{ip}` for IPs, `null` for domains and hashes. `abuseipdb(ioc)` → `https://www.abuseipdb.com/check/{ip|domain}`, or `…/check-block/{network}/{len}` for a CIDR only at the browser-verified lengths (IPv4 24–31; IPv6 52, 56, 64, 96, 120, 127), `null` for hashes and anything else (ADR-0025, spec §4.14). `encodeSegment(value)` is `encodeURIComponent` with `:` kept literal (ADR-0015 #2); `lookup.js` uses it too.

## Lookup engine (Phase 04)
`src/lookup.js` → `NXI.lookup`. No DOM; the only file that calls `fetch(` (S3). Reads `fetch`, `AbortController`, `setTimeout` and `clearTimeout` from `globalThis` at call time, so tests inject fakes into the `vm` context.

**Source table** (`NXI.lookup.sources`, one entry `{ id, label, appliesTo, url(value, type), parse(json, status) }` per endpoint, in request order):

| id | Applies to | URL | Non-2xx handling |
|---|---|---|---|
| `rdap-ip` | ipv4, ipv6 | `https://rdap.org/ip/{ip}` (302 to the registry) | unavailable |
| `ripe-prefix` | ipv4, ipv6 | `https://stat.ripe.net/data/prefix-overview/data.json?resource={ip}` | unavailable |
| `ripe-rir` | ipv4, ipv6 | `https://stat.ripe.net/data/rir/data.json?resource={ip}&lod=2` (ADR-0015 #1) | unavailable |
| `internetdb` | ipv4, ipv6 | `https://internetdb.shodan.io/{ip}` | 404 → `empty` (`exposure.noData`); 429 and others → unavailable |
| `ipinfo` | ipv4, ipv6 | `https://ipinfo.io/{ip}/json` | 401/403/429 → `hidden`; others → unavailable |
| `dns-a`, `dns-mx`, `dns-ns` | domain | `https://dns.google/resolve?name={domain}&type=A` (MX, NS) | unavailable; `Status: 3` → `empty` + `nxdomain` |
| `rdap-domain` | domain | `https://rdap.org/domain/{domain}` | unavailable (e.g. `.de` has no RDAP service: 404) |
| `hashlookup` | md5, sha1, sha256 | `https://hashlookup.circl.lu/lookup/{type}/{hash}` | 404 → `empty` (`hash.known: false`); CORS block → unavailable |

**Queue (R8).** One global FIFO; one request in flight (`_stats().maxInFlight` stays 1); 250 ms gap after each response; 8 s timeout per request (`AbortController` plus a race, so a stalled body read also times out). `fetch(url, { method:'GET', mode:'cors', credentials:'omit', referrerPolicy:'no-referrer', cache:'default', redirect:'follow', signal })`, no headers (a CORS simple request, no preflight). The first request of an idle queue starts on the next tick, so `run()` can enqueue and prioritise first. `prioritize(value)` moves that IOC's pending jobs (and its resolved IP's) to the front, keeping their order; `run()` calls it for every IOC that is still loading, so the last clicked IOC goes next. A consumer that throws never stops the queue.

**Cache.** `Map<value, record>` in memory for the page session, never persisted. `run(ioc, onUpdate, { live })` returns the live entry and calls `onUpdate(entry)` synchronously (replay), then after every source, then once more when `status` becomes `done`; finished entries replay with zero requests. Results for a closed card still fill the cache. `unsubscribe(value, fn)` detaches a listener. `abortPending()` (Live lookups switched off) empties the queue, aborts the request in flight and forgets unfinished entries (`cancelled: true`).

**Auto-research scheduler (Phase 08a, ADR-0024, spec §4.13).** `prefetch(iocs, { delayMs })` replaces the background list with the eligible values (`PREFETCH_TYPES` ipv4, ipv6, cidr, domain; `precheck` drops reserved and invalid ones, the same rules as `run`), deduped, in the caller's order. One background IOC at a time, started with `run(ioc, listener, { live: true })` when three gates are open: `settled` (`config.settleMs`, 1000 ms after the last `prefetch` call), `delayed` (`clampDelay(delayMs)` after the previous background record became `done`; a domain waits for its child) and an idle queue (`step` calls `onIdle()` when the queue drains, which re-runs `tick` if it was waiting). Values that already have a record (cached, or clicked and loading) are skipped without a slot. `cancelPrefetch()` clears the list and the settle timer (a background IOC in flight finishes); `abortPending()` calls it. An InternetDB 429 sets `entry.rateLimited = ['internetdb']` in `applyResult` and calls `pausePrefetch('rate-limit')`, which stops the scheduler for the session. `prefetchStatus()` → `{ active, done, total, paused, reason }` (done = listed values whose record is done); `onPrefetch(fn)` is told on every change. App side: `bindAutoResearch` (`#toggle-auto` via `bindBooleanPref` with `KEYS.auto = 'nxi.auto'` and `AUTO_RESEARCH_DEFAULT`; `aria-disabled` while Live is off; `#auto-progress` cue from `progressText`; `#notice` from `noticeText`) and `sync()`, called on every list render (`list.onRender`), on its own click and on the Live lookups click, which calls `prefetch(autoTargets(list.result))` or `cancelPrefetch()`.

**Skips (no request, not cached).** `skipped: 'reserved'` (`ioc.reserved` or `NXI.extract.classifyIp`, R6 + ADR-0012 #6), `'live-off'` (`{ live: false }`, A5), `'invalid'` (value fails the type's sanity pattern), `'error'` (an unexpected exception; never thrown).

**Entry model.**
```
{ value, type, status: 'loading'|'done', skipped?, cancelled?,
  sources: { <id>: 'pending'|'ok'|'empty'|'unavailable'|'hidden' },
  sections: {
    location: { cc, flag, city?, region? },                                  // city/region only from ipinfo (R11)
    network:  { asn, holder, org, handle, name, cidr, range, rir, allocation },
    exposure: { ports[], hostnames[], cpes[], tags[], vulnCount } | { noData: true },
    domain:   { a[], mx[], ns[], nullMx?, nxdomain?, registrar, created, expires, ageDays, status[], nameservers[] },
    hash:     { known, filename?, source?, size?, trust? },
    resolved: { ip, status, sections, sources } | { ip, status:'done', skipped:'reserved', reserved }   // domains (R10)
  } }
```
Every section object (except `resolved`) also has `from` (field → source id) and `alt` (field → `[{ value, source }]` from sources that disagreed); nothing is merged into a new value (ADR-0015 #3). A field is present only if a source returned it. `sectionState(entry, name)` → `loading` | `ready` | `unavailable`, using `SECTION_SOURCES`.

**Normalisers** (`NXI.lookup.normalize`, pure, never throw): `rdapIp`, `rdapDomain(json, now)`, `ripePrefix`, `ripeRir`, `internetdb`, `ipinfo`, `dnsAnswer(json, 'A'|'MX'|'NS')`, `hashlookup`. RDAP parsing walks `entities` (nested too) for the `registrant` (preferring vCard `kind: org`) or `registrar` role, reads `fn` (else `org`) from `vcardArray`, takes `cidr0_cidrs` and `startAddress`–`endAddress`, `arin_originas0_originautnums` for an origin ASN, and the `registration`/`expiration` events (invalid dates are dropped). Domain age is whole days from `registration` to now.

**Domain pipeline (R10).** A → MX → NS → RDAP domain; when the A answer arrives, the first A record, if public, starts the IP pipeline as its own cache entry, inserted right after the domain's remaining jobs; the domain is `done` when both are.

**Indicators rule (R12, ADR-0014).** `indicators(sections)` → `{ level: 'gray'|'amber'|'red', reasons[] }` from `exposure` (or `resolved.sections.exposure`): red tags `tor vpn proxy malware c2 compromised doublepulsar` or any CVE → red; `pqc` ignored; any other tag or ≥ 5 ports → amber; otherwise gray. Reasons: red tags, other tags, "N CVEs", "N ports". Hashes: gray, "known file (CIRCL hashlookup)" when known. `flag(cc)` → regional-indicator emoji or `''`.

**Debug hooks.** `_stats()` → `{ queued, inFlight, requests, maxInFlight, cached }`, `_reset()`, `configure({ gapMs, timeoutMs })`; none of them log.

**Smoke test.** `node scripts/smoke_lookup.mjs 8.8.8.8 example.com <sha256>` runs the real pipeline with Node's `fetch` and prints the entries (needs network; not in CI). It sets a neutral `User-Agent`, because rdap.org answers 403 to Node's default one; browsers are unaffected.

## Popover card (Phase 05)
`src/card.js` → `NXI.card`: `open(ioc, anchor, row)`, `close()`, `isOpen()`, `refreshMode()`, `consumeToggle(row)`, plus pure helpers `positionCard(pointer, size, viewport, side?) → { x, y, left, up }`, `buildModel(ioc, entry, { mode })`, `formatAge`, `formatDate`. No DOM at load time.
- **Model then DOM.** `buildModel` turns an engine entry into plain data (header, indicators `{ level, text }`, `note` for reserved / live-off / no lookup, `sections[]` with `state` `loading|ready|unavailable` from `NXI.lookup.sectionState`, rows with `alt` notes, `more` while a contributing source is still pending, source labels, links). The controller renders it with `createElement`/`textContent`; each section is keyed and replaced only when its JSON signature changes, and gets a short fade (`.filled`) when it leaves `loading`.
- **Sections.** IP: Location (flag + city/region/country name from `Intl.DisplayNames`), Network (ASN, holder, org, net name, handle, CIDR, range, RIR, allocation), Exposure (ports, CVE count, hostnames, tags, CPEs after 5 in a `<details>`; `noData` → "No exposure data"). Domain: Domain (registrar, created + age, expires, status, nameservers with RDAP's set as an alt when different, MX or null MX, NXDOMAIN note), "Resolves to" (A records, then the first public IP's Location/Network/Exposure, or a private/reserved note). Hash: known file (with the CIRCL CC BY link), "Not in CIRCL hashlookup", or unavailable. Every type: neutral "Reputation checks live on VirusTotal" and the launch buttons from `NXI.links`.
- **Flow.** `open` builds the shell, appends it to `#card-root`, calls `NXI.lookup.run(ioc, update, { live })` (synchronous first render; `run` prioritises the IOC), positions it, observes its size, focuses it and plays the click voice. `close` unsubscribes (results keep filling the cache), removes the node and returns focus per ADR-0017.
- **Positioning and dismissal.** ADR-0017: layout-size measurement, side chosen once then clamped; capture-phase listeners for `keydown` (Esc, Tab cycling), `pointerdown` (outside → close, except `.actions` and `.toggles`; same row → toggle) and `scroll` (outside the card, after a 150 ms grace); window `resize` re-clamps.
- **Styling.** Card on `--panel` with `--border`, `--radius`, `--shadow`, `--glow`; indicators `--ind-gray|amber|red`; brand `--vt-bg/fg`, `--abuseipdb-bg/fg`, `--ipinfo-bg/fg` (ADR-0016). Open = 150 ms fade + scale from 0.97; skeleton shimmer; all removed by the reduced-motion rule.

## Audio (Phase 05)
`src/audio.js` → `NXI.audio`: `prime()` creates or resumes the `AudioContext` and is called from user gestures (capture `pointerdown`/`keydown`, the Sounds button) only while `NXI.prefs.sound.on`; `hover(type)` (row `mouseover`/`focusin`, at most one per 60 ms) and `click(type)` (card open) play the spec §4.6 B5 voices through `plan(kind, type)` (gain ≤ 0.05, ×1.12 for domains, ×0.89 for hashes). Any Web Audio error is swallowed.

## Header link (Phase 05)
`CUSTOM_LINK_LABEL` / `CUSTOM_LINK_URL` at the top of `src/app.js` (ADR-0018). `NXI.app.customLink(label, url)` returns `{ label, url }` or `null` (label < 2 characters after trimming, or not an absolute http(s) URL); `init` inserts the `<a class="toggle custom-link">` before `#toggle-live`.

## Block message and click-to-copy (Phase 06a, ADR-0019)
- **Setting.** `PREAMBLE` at the top of `src/app.js` (default `'SOC please block: '`).
- **Pure helpers** on `NXI.app`: `preambleLine(p)` (trailing whitespace removed), `blockMessage(preamble, iocs, mode)` (line 1 then one IOC per line, `\n`, no trailing newline; `defang` in Defanged mode), `blockPreview(preamble, iocs, mode, cap)` (popup text, `PREVIEW_CAP` = 20 then "… and N more") and `createSelection()`: a `Set` of lower-cased values with `has`, `set(ioc, on)`, `setResult(result)` (drops vanished values), `selected()` (list order), `count`, `message`, `preview`. All load in `node:vm` (`tests/app.test.mjs`).
- **Wiring.** `IocList` takes the selection: `render` calls `selection.setResult` and then `onRender`; `makeRow(ioc, mode, selected)` puts `input.ioc-select` (`tabIndex -1`) before `span.ioc-value`, and keeps the value span and checkbox as the expandos `row.nxiValue` / `row.nxiBox` (`refreshMode` and `rowAnchor` use `nxiValue`, no longer `firstChild`). Selected rows have class `is-selected`. `bindRows` (was `bindCard`) handles `change` on checkboxes, row click (copy, then `consumeToggle`/`card.open`) and row keys (Enter copy + open, Space toggle). `bindPreamble` fills `button#preamble` (`.preamble-text`, `.preamble-state`, `data-count`, `aria-label`) and drives `#preamble-tip` with `NXI.card.positionCard`; it re-renders on selection changes, list renders and `NXI.display.onChange`. `init` exposes the read-only `NXI.selection` (`count`, `values`, `message`).
- **Layout.** `div.ioc-column` holds the pane and `section.ioc-pane` in the middle grid column; `.ioc-pane` max height is reduced by `--preamble-h` (4.4rem).
- **Card.** `KEEP_OPEN` adds `.ioc-select, .preamble-pane`.
- **No network, no storage.** Selection, hover and pane clicks make no request and write nothing (verified with the Network panel, 2026-12-15 17:01 CST).

## IOCs added from the card (Phase 06b, ADR-0020)
- **Shared rule.** `NXI.extract.classify(value)` turns one standalone value into the IOC object extraction would make (or null) and `NXI.extract.key(ioc)` returns extraction's dedupe key. Both the store and the card model use them, so validation and dedupe have one definition.
- **Store.** `NXI.app.createAdded()` (pure): `add(candidates, origin)`, `remove`, `clear`, `list`, `count`, `has` (extracted or added), `isAdded`, `merge(extracted)`. Added IOCs carry `ioc.added = { from, field }`. `merge` remembers the extraction's keys, drops added values it now contains (extracted wins) and returns a new result with each group's added rows after its extracted rows (`total` includes them, `added` counts them). In memory only.
- **List.** `IocList` keeps `extracted` (last extraction) and `result` (merged; Copy all, the selection and the block message read this). `show(extracted)` renders the merge; `addIocs(candidates, origin)` and `removeAdded(value)` re-render without re-extracting; `has(value)`, `rowFor(value)`. `bindMemo` clears the store when the memo is empty or whitespace. `makeRow` gives added rows `is-added`, `data-added-from`, `span.added-marker` (title + off-screen provenance) and `button.added-remove` (`tabIndex -1`). `bindRows` routes a click on `.added-remove` to removal (no copy, no card, no click voice) and Delete/Backspace on a focused added row to removal with focus moved to the next row. Read-only `NXI.added` (`count`, `values`).
- **Card → list hook.** The card model's items rows for Hostnames (Exposure, also the resolved IP's) and A record(s) get `add: { field, from, candidates }`; `renderRows` adds `button.card-add` (expando `nxiAdd`). `paintAdd` derives `Add` / `Add N` / `Added` (`aria-disabled`) from `NXI.iocList.has` each time; `onAdd` calls `NXI.iocList.addIocs` and reports through `NXI.iocList.status`. `card.js` knows nothing else about the list.
- **Card stability across re-renders.** `IocList.render` calls `NXI.card.holdScroll()` (scroll events within 150 ms do not dismiss), restores `#iocs.scrollTop`, and finally calls `NXI.card.syncList(findRow)`, which repoints the card's row to the new node for the same value (or null) and repaints Add buttons. `KEEP_OPEN` adds `.added-remove`.
- **No network, no storage.** Add, ✕, Delete and the re-renders make no request and write nothing (verified with resource timings and the lookup queue's counters, 2026-12-15 18:12 CST).

## Hardening (Phase 07, ADR-0021)
- **Card limits** (`card.js`, view model only; the cache keeps what the source returned): `clip()` cuts a value to `MAX_TEXT` 200 characters with `…`; `itemsRow(label, values, visible)` shows up to `ITEMS_VISIBLE` 50 values and at most `VISIBLE_CHARS` 600 characters inline, the rest up to `ITEMS_MAX` 500 in the "N more" `<details>`, and sets `omitted` (rendered "(N more not shown)") beyond that. `withAdd` receives the full list, so the Add button still sees every value.
- **Lookup limits** (`lookup.js`): a body longer than `config.maxResponseChars` (2,000,000, settable via `configure`) resolves `{ ok: false, reason: 'too-large' }` without parsing; `uniq` uses a `Set`; `indicators()` lists at most 6 tags then "+N more tags".
- **Memo wrap** (`app.js` `bindMemo`): the `input` handler sets `wrap="off"` on the memo synchronously when `value.length > NOWRAP_CHARS` (256 KiB) and `soft` otherwise (`NXI.app.memoWrap`), so a huge paste is laid out unwrapped from its first frame.
- **QA harness** `scripts/qa_browser.mjs` (dev-only, zero dependencies, not in CI): launches headless Chromium or Brave with a throwaway profile, opens `index.html` over `file://` and drives it over the DevTools protocol (Node's built-in `WebSocket`). Scenarios `matrix`, `links`, `static`, `perf`, `hostile`, `a11y` (and `cidr`, Phase 07a); results in `docs/NXI_QA.md`.

## CIDR blocks (Phase 07a, ADR-0022, spec §4.12)
- **Extraction** (`extract.js`). `/` stays a token boundary; `handleToken` looks at the character after the token: if it is `/` and the token is not right after `://`, `prefixAfter(text, end)` reads a length (no leading zero, at most 3 digits) and checks the boundary after it (not a token character, not `/`, not `.` + alphanumeric). A strict IPv6 token (or `::`) with a length ≤ 128, or an IPv4 last `:`-part with a length ≤ 32, becomes `{ value: '<address>/<len>', type: 'cidr', reserved? }` in the new `cidrs` group, instead of the bare IP. `v4Net`/`v6Net` mask the address to the network: dedupe key `c4:<network>/<len>` / `c6:<expanded groups>/<len>`, reserved label from the network address. `parseCidr(value)` validates a standalone value (`classify`, `key`); `cidrNetwork(value)` returns the RFC 5952 / dotted network form; `defang` handles `cidr` (address part, `/len` kept); `format` reads `ips, cidrs, domains, hashes`.
- **List** (`app.js`). `GROUPS` gains `['cidrs', 'Networks (CIDR)']` after IPs; everything that walks `GROUPS` (rendering, counts, paging, selection order, `merge`, Copy all) picks it up; `merge` sums `total` over `GROUPS`. `cidrSize(value)` (pure) gives `{ len, family, text, broad }`: every CIDR row's `title` is the size text; below `BROAD` (`/16` IPv4, `/32` IPv6) the row gets `data-broad` and `span.marker.broad-marker` "broad" (dashed, muted colour; size in title and off-screen text). `createAdded().add(…, { from, field, sources })` stores `ioc.added.source`; the marker's provenance reads "(CIDR, RDAP)".
- **Card** (`card.js`). `networkSection(entry, from)` keeps CIDR as a value row and gives it `add` from `cidrCandidates(sec)`: the primary value split on `,` plus each `sec.alt.cidr` value, as `{ value, source }`. `addSpec` validates with `classify` against the per-field `ADDABLE` map (CIDR: `cidr` only) and returns `{ field, from, candidates, sources }`; `renderRows` puts the Add button after a value row's text; `paintAdd` nouns "CIDR block(s)"; `onAdd` passes `sources` to `NXI.iocList.addIocs`. `buildModel` for `cidr`: sections Location and Network (no Exposure), the reserved label via `classify`, reputation text "No reputation page for ranges; …" when there is no VT link; `buildShell` renders no footer when there is no launch link.
- **Lookups** (`lookup.js`). `VALID.cidr` plus `NXI.extract.classify` (type `cidr`) before anything runs; reserved CIDRs are skipped (R6). `rdap-ip`, `ripe-prefix` and `ripe-rir` apply to `IP_NET` (`ipv4`, `ipv6`, `cidr`); `resource(v, type)` sends a CIDR as its normalised network with the address part encoded by `encodeSegment` and a literal `/<digits>` (rdap.org answers 400 to `%2F`). Normalisers are unchanged: an RDAP or RIPEstat prefix response has the same shape as an address response (fixtures `*-8.8.8.0-24.json`). The cache key is the value as written.
- **Links** (`links.js`). `vt()` returns `null` for `cidr`; `ipinfo()` returns `https://ipinfo.io/ips/<network>/<len>` only for IPv4 `/8`, `/16`, `/24` (the only range reports ipinfo serves; others 404). `abuseipdb()` returns a `check-block` URL only for the verified lengths (`ABUSEIPDB_V4_LENGTHS`, `ABUSEIPDB_V6_LENGTHS`). `encodeSegment` is unchanged.
- **QA** `scripts/qa_browser.mjs`: `matrix --iocs` appends values missing from the sample to the paste; new `cidr` scenario (Add on the 8.8.8.8 card, list group, broad marker, block message, the CIDR card and a no-launch-button card; `--shots dir` writes screenshots).

## Release packaging (Phase 08)
`const VERSION` at the top of `src/app.js` is the single version source (shown in `#app-version`, read by `scripts/package.mjs`). `node scripts/package.mjs` writes `dist/nxioc-<version>.zip` with Node built-ins only: entries sorted, fixed DOS timestamp (2026-01-01 00:00), fixed `0644` mode, level-9 deflate, so two runs give the same SHA-256. The zip holds `index.html`, `src/`, `README.md`, `LICENSE`, `NOTICE`, `THIRD_PARTY_NOTICES.md` and `samples/` (not `docs/`, `tests/` or `scripts/`). `dist/` is git-ignored.

## File layout
```
nxioc/
├── index.html                  # the app: three panes + header controls; meta CSP; classic <script> tags in order
├── src/
│   ├── styles.css              # themes (dark default / light), layout, card, skeletons, motion, reduced-motion
│   ├── tlds.js                 # GENERATED IANA TLD snapshot (scripts/update_tlds.mjs), data only
│   ├── extract.js              # PURE: refang, match, classify, dedupe, group, defang  -> NXI.extract
│   ├── links.js                # PURE: VirusTotal / IPinfo / AbuseIPDB launch-URL builders         -> NXI.links
│   ├── lookup.js               # sources, queue, cache, timeouts; PURE normalisers + indicators rule -> NXI.lookup
│   ├── card.js                 # popover card: render, skeletons, positioning, dismissal -> NXI.card
│   ├── audio.js                # Web Audio hover blips (default off)                    -> NXI.audio
│   └── app.js                  # wiring: memo input, list rendering, buttons, prefs, toggles
├── samples/NXI_mixed-sample.txt  # mixed paste used for QA (documentation ranges + public infra only)
├── scripts/
│   ├── check.mjs               # policy gates (forbidden APIs, fetch placement, CSP, link attrs, layout)
│   ├── update_tlds.mjs         # regenerates src/tlds.js from IANA (dev-time network only); --check
│   ├── smoke_lookup.mjs        # runs the real lookup pipeline from Node (network; not in CI)
│   ├── package.mjs             # deterministic dist/nxioc-<version>.zip (Phase 08)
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
memo `input` (150 ms debounce) → `NXI.extract.extract` (cap → refang → scan → classify → dedupe → group) → `IocList.render` (paged rows, Raw/Defanged) → Copy all. No network request anywhere in this path (S2; verified with DevTools Network in Chromium and Brave). Then: click → `NXI.lookup.run` (skip reserved / live-off; else one global sequential queue, session cache, 8 s timeouts, silent failure; domain → first public A record → IP pipeline) → `onUpdate(entry)` per source → card (progressive sections, `NXI.lookup.indicators`, `NXI.links` launch buttons). Row clicks and Enter are delegated on `#iocs` in `app.js` (`bindRows`; Space toggles selection since Phase 06a). The only other start is the auto-research scheduler (Phase 08a): after each render, with Live lookups and Auto-research on, `NXI.prefs.auto.sync()` hands the listed IPs, CIDRs and domains to `NXI.lookup.prefetch` (§4.13 amends S2).

## Security model
See `docs/NXI_SPECIFICATION.md` §4.3 (S1–S6). Enforced by `scripts/check.mjs` and gitleaks in CI (`.gitleaks.toml`: default rules plus one allowlist entry for a public Snap signing-key ID inside the captured CIRCL fixtures, matched on value and path together). Threat model: [NXI_THREAT_MODEL.md](NXI_THREAT_MODEL.md) (Phase 07); browser QA evidence: [NXI_QA.md](NXI_QA.md).

## Testing
`node --test tests/` (`node:test` + `node:vm`, no dependencies) and `node scripts/check.mjs`; CI runs both plus `node scripts/contrast.mjs`.
- `tests/helpers.mjs` `loadNXI(files, globals)` loads the named `src/` files into one fresh `vm` context (seeded with `globals`, e.g. a fake `fetch` and timers) and returns its `NXI`.
- `scripts/check.mjs` gates: forbidden APIs (`innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval(`, `new Function`, import/export, `XMLHttpRequest`, `WebSocket`, `sendBeacon`, `console.*`), `fetch(` only in `lookup.js`, exact CSP meta tag and no inline script/style/handlers/external URLs in `index.html`, `target="_blank"` with `rel="noopener noreferrer"`, `localStorage` keys limited to `nxi.theme|sound|live`, every script compiles and no package dependencies, script order. Prints the `src/*.js` line total.
- `scripts/contrast.mjs` (reworked in Phase 03a for the Nx variables: text, muted and accent on bg/panel/accent-soft, on-accent on accent, accent on accent-soft at 3:1) computes WCAG contrast for each theme pair (text 4.5:1, focus ring 3:1); includes text on the hovered-row background since Phase 03; all pass (lowest: dark toggle-on 6.65:1, light button 6.16:1).
- `tests/extract.test.mjs` (Phase 03): 97 table cases (each type positive and negative, every R3 form, boundaries), refang, dedupe, grouping, 50 `classifyIp` cases (every range plus public neighbours), defang round-trips, the golden output of `samples/NXI_mixed-sample.txt`, the input cap, hostile inputs, a 1,000-iteration fuzz loop, a 2 MiB performance budget (< 250 ms median) and both clipboard paths with fake `navigator`/`document`.
- `node scripts/update_tlds.mjs --check` is a manual step (needs network).
- `tests/card.test.mjs` (Phase 05): `positionCard` (default placement, right/bottom/corner flips, neither side fitting, tiny viewports, a full-viewport grid sweep, sticky sides, malformed input), `buildModel` from entries produced by the real pipeline on captured fixtures (8.8.8.8, example.com with its resolved IP, NXDOMAIN, a private A record, DNS failure, three hash outcomes, every source failing, ipinfo 429, reserved / live-off / cancelled skips, alt values, CPE collapse, malformed entries), formatters, `NXI.audio` with a fake `AudioContext`, and `NXI.app.customLink`. `tests/helpers.mjs` also exports `fakeClock()` and `fakeFetch()` (moved from `lookup.test.mjs`).
- `tests/cidr.test.mjs` (Phase 07a): CIDR extraction table (lengths, boundaries, URL paths, dates, defanged, IPv6, `::/0`), dedupe by network, reserved labels, `classify`/`key`/`defang`/`cidrNetwork`/`format`, `cidrSize` and the broad threshold, the store and selection with a `cidrs` group, the CIDR row's add spec from real RDAP + RIPEstat fixtures (agreeing 8.8.8.8, disagreeing Cloudflare, in a domain's resolved IP), non-CIDR and hostile alternatives never offered, the CIDR card (sources, sections, links, reputation), CIDR URLs with a literal `/` and normalised host bits, reserved/invalid/live-off skips, and launch-link templates.
- `tests/hostile.test.mjs` (Phase 07): hostile paste, markup and 5,000-character strings in RDAP/RIPEstat/ipinfo, 10,000 ports, long tags, hostile hostnames never offered to Add, linear normalising of 100,000-element arrays, `__proto__`/`constructor` keys, oversized bodies, launch-template escapes, `memoWrap`.
- `tests/links.test.mjs` (Phase 04): every IOC type, IPv6, encoding, the `null` IPinfo link for domains and hashes, malformed input.
- `tests/lookup.test.mjs` (Phase 04): every normaliser against every fixture in `tests/fixtures/` (listed with URLs and capture times in its `README.md`), malformed input, the indicators rule, and the pipeline under a virtual clock and a fake `fetch` that counts concurrency: strict sequencing with the gap, the 8 s timeout on a never-resolving request, failures skipped, `prioritize`, cache replay with zero fetches, the domain → IP chain (public only), NXDOMAIN, reserved/live-off/invalid skips, ipinfo 401/403/429 → hidden, InternetDB 404 → empty, `abortPending`.

