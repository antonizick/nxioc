# NXI Phase 04: Keyless lookup engine & launch links

**Model:** Opus 5.5 (`/model claude-opus-5-5`) · **Depends on:** 02 · **Branch:** `phase-04-lookup-engine` · **Gate:** auto

## Read first
`CLAUDE.md`, `prompts/NXI_shared-instructions.md`, and the spec sections §2 (all), §3, §4.1 (A2, A5), §4.2 (R1, R6, R8, R9, R10, R11, R12, R13), §4.3 (S2, S3, S5, S6). ADR-0002, ADR-0005, ADR-0008. Phase Log entries for Phases 01 and 02. **Parallel note:** Phase 03 may be running at the same time. It owns `src/extract.js`, `src/tlds.js`, `src/app.js` list rendering and `tests/extract*.test.mjs`, so do not edit those files. Phase 03 exports `NXI.extract.classifyIp`; until it is merged, take the reserved flag as an input (`ioc.reserved`) instead of calling it.

## Goal
A pure, tested, DOM-free data layer for the popover. `NXI.lookup.run(ioc, onUpdate)` fetches the keyless sources **sequentially** with a small delay, caches per IOC for the session, never throws, and emits normalised, section-shaped results as they arrive. `NXI.links` builds the VirusTotal and IPinfo launch URLs. A pure rule derives the indicators strip from real signals only.

## Tasks
1. **Capture fixtures first** (dev time, from this machine with `curl`): save real responses to `tests/fixtures/<source>-<case>.json` for: `rdap.org/ip` (8.8.8.8 → ARIN, 193.0.6.139 → RIPE, 1.1.1.1 → APNIC; record the redirect target), `rdap.org/domain` (example.com, plus one ccTLD such as a `.de` or `.uk` domain you confirm resolves via rdap.org, or record that it 404s), RIPEstat prefix-overview and rir (same IPs), InternetDB (8.8.8.8; one address whose `tags` include `tor` or `vpn`, found by trying known public Tor exit addresses from the Tor Project's public exit list; a 404 case), ipinfo (200, and note whether you hit 429), dns.google A/MX/NS (example.com, and an NXDOMAIN case, `Status: 3`), hashlookup (empty-file MD5/SHA-1/SHA-256 and a not-found hash, recording the ACAO header). Use public infrastructure and documentation values only (S6). Write `tests/fixtures/README.md` listing each file, its URL and the capture timestamp. Re-check the CORS headers of spec R1 and add what you saw to the Phase Log.
2. **`src/links.js` → `NXI.links`**, pure: `vt(ioc)` → `https://www.virustotal.com/gui/ip-address/{ip}` (IPv4 and IPv6), `/gui/domain/{domain}`, `/gui/file/{hash}` (all hash types, ADR-0008 Proposed); `ipinfo(ioc)` → `https://ipinfo.io/{ip}` for IPs, `null` otherwise. Values are `encodeURIComponent`-ed and come only from the extractor's validated value (S5).
3. **`src/lookup.js` → `NXI.lookup`**:
   - **Source table**: one entry per endpoint `{ id, label, appliesTo, url(ioc), parse(json, status) }`, with the URL templates exactly as in spec §2.1.
   - **Queue** per R8: global FIFO, one in flight, about 250 ms gap, 8 s `AbortController` timeout, fetch options `credentials:'omit'`, `referrerPolicy:'no-referrer'`, `mode:'cors'`. `prioritize(iocValue)` moves that IOC's pending jobs to the front.
   - **Cache** per R8: `Map<value, { status: 'idle'|'loading'|'done', sections, sources: {id: 'ok'|'empty'|'unavailable'|'hidden'} }>`, in memory only. `run()` on a cached IOC replays the cache to `onUpdate` synchronously.
   - **Failure semantics** per R9 (catch everything; CORS errors surface as `TypeError`, so treat them as unavailable); ipinfo 401/403/429 → `hidden`; InternetDB 404 → `empty` (valid "no data").
   - **Domain pipeline** per R10: A → MX → NS → RDAP domain, then, if the first A record is public, the IP pipeline for it, delivered under `sections.resolved`.
   - **Reserved IPs** (R6) and **Live lookups OFF** (A5): `run()` makes no request and returns `{ status:'done', skipped:'reserved'|'live-off' }`.
     *(Phase 03 note)* An extracted IP carries `ioc.reserved` (a label) when reserved; `NXI.extract.classifyIp(value)` returns the same label or `null` (`extract.js` loads before `lookup.js`). Use it rather than a second range list; ADR-0012 #6 lists the ranges beyond R6. Also, `samples/NXI_mixed-sample.txt` has a placeholder paragraph for a Tor exit address: once your InternetDB fixture confirms the `tor` tag, add that address there and add it to the golden test in `tests/extract.test.mjs` (expected IPs, `total`), since the golden test asserts the sample's exact output.
   - **Pure normalisers** `normalize.rdapIp(json)`, `rdapDomain`, `ripePrefix`, `ripeRir`, `internetdb`, `ipinfo`, `dnsAnswer`, `hashlookup` → section fields: `location {city, region, country, cc}`, `network {asn, holder, org, handle, name, cidr, range, rir, allocation}`, `exposure {ports, hostnames, cpes, tags, vulnCount}`, `domain {registrar, created, expires, ageDays, status[], nameservers[], a[], mx[], ns[]}`, `hash {known, filename, source, size?}`. When sources disagree (for example RDAP vs RIPEstat ASN), keep both and mark which came from where; never merge into a made-up value. Parse RDAP `entities`/`vcardArray` defensively (registrar role, org name), the `cidr0_cidrs` extension or the start–end range, and the `events` array for registration and expiration.
   - **Indicators rule** `indicators(sections) → { level: 'gray'|'amber'|'red', reasons: string[] }` per R12, finalised against the real tag values you saw in fixtures. Record the final tag list in a new ADR. Never reference VirusTotal in the reasons.
   - **Country flag** helper `flag(cc)` → regional-indicator emoji or `''` (R11).
4. Expose a tiny debug hook (`NXI.lookup._stats()` returning queue length and request count) for Phase 05 and 07 testing; it must not log by default.

## Out of scope
Any DOM or card rendering (05), extraction (03), README (06).

## Tests
`tests/lookup.test.mjs` and `tests/links.test.mjs` (load via `loadNXI`, inject a fake `fetch` and fake timers into the vm context): every normaliser against every fixture; malformed JSON and missing fields never throw; the queue runs strictly sequentially with the gap, honours timeouts (a never-resolving fake), skips failures and continues; `prioritize` reorders; cache replay makes zero new fetches; the domain pipeline chains into the IP pipeline only for a public A record; reserved and live-off skip all fetches; ipinfo 429 → hidden; InternetDB 404 → empty; the indicators rule for gray/amber/red cases; `links` for every IOC type, including IPv6 and the null IPinfo link for domains and hashes. `node scripts/check.mjs` passes (`fetch(` only in `lookup.js`).

## Acceptance criteria
- All fixture-driven tests pass; the queue is provably sequential (the test asserts max concurrency of 1).
- A Node smoke script (not committed to CI, since it needs network: `node scripts/smoke_lookup.mjs 8.8.8.8 example.com e3b0…b855`) runs the real pipeline with Node's global `fetch` and prints the normalised sections. Paste its output, trimmed, in the Phase Log.
- No invented values: every field in the output traces to a fixture key (spot-check three in the Phase Log).

## Phase-specific docs
`docs/NXI_ARCHITECTURE.md` (source table, queue/cache semantics, failure states, normalised model, indicators rule), `tests/fixtures/README.md`, THIRD_PARTY_NOTICES (sources, verified terms links), CHANGELOG, ADR for the indicators tag list (and any normaliser decision). Then the standard close-out checklist.
