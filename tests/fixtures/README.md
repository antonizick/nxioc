# NXI test fixtures: captured keyless API responses

Real responses captured with `curl -sSL -H 'Origin: null'` from the reference machine on **2026-12-15 13:52 CST** (Phase 04), except `ripe-rir-*.json` (re-captured with `lod=2` at 13:55 CST) and `internetdb-tor.json`, `internetdb-429.json`, `rdap-ip-2001.4860.4860..8888.json` (13:56–13:58 CST). Only public infrastructure, reserved names and documentation addresses (spec S6). Response bodies are stored unmodified; headers were checked and summarised below, then discarded.

| File | URL | HTTP | Notes |
|---|---|---|---|
| `rdap-ip-8.8.8.8.json` | `https://rdap.org/ip/8.8.8.8` | 302 → 200 | Redirects to `https://rdap.arin.net/registry/ip/8.8.8.8`. ARIN: no `country`, empty `arin_originas0_originautnums` |
| `rdap-ip-193.0.6.139.json` | `https://rdap.org/ip/193.0.6.139` | 302 → 200 | Redirects to `https://rdap.db.ripe.net/ip/193.0.6.139`. First attempt timed out after 20 s; retry took 0.9 s |
| `rdap-ip-1.1.1.1.json` | `https://rdap.org/ip/1.1.1.1` | 302 → 200 | Redirects to `https://rdap.apnic.net/ip/1.1.1.1` |
| `rdap-ip-2001.4860.4860..8888.json` | `https://rdap.org/ip/2001:4860:4860::8888` | 302 → 200 | ARIN; the same URL with `%3A` instead of `:` answers **400** (ADR-0015) |
| `rdap-domain-example.com.json` | `https://rdap.org/domain/example.com` | 302 → 200 | Redirects to `https://rdap.verisign.com/com/v1/domain/example.com` |
| `rdap-domain-nic.uk.json` | `https://rdap.org/domain/nic.uk` | 302 → 200 | ccTLD: redirects to `https://rdap.nominet.uk/uk/domain/nic.uk`; no registration/expiration events published |
| `rdap-domain-denic.de.json` | `https://rdap.org/domain/denic.de` | 404 | `.de` has no RDAP service in the IANA bootstrap: "No RDAP service is available for this resource" |
| `ripe-prefix-{8.8.8.8,193.0.6.139,1.1.1.1}.json` | `https://stat.ripe.net/data/prefix-overview/data.json?resource={ip}` | 200 | ASN + holder + announced prefix |
| `ripe-rir-{8.8.8.8,193.0.6.139,1.1.1.1}.json` | `https://stat.ripe.net/data/rir/data.json?resource={ip}&lod=2` | 200 | `lod=2` adds `status` (allocation), `country`, `registration`; `lod=1` (the spec's URL) returns only the RIR name (ADR-0015) |
| `rdap-ip-8.8.8.0-24.json` | `https://rdap.org/ip/8.8.8.0/24` | 302 → 200 | Phase 07a, 2026-12-15 19:35 CST: a **prefix** query (literal `/`; `%2F` answers **400**). ARIN `NET-8-8-8-0-2`, same shape as an address response |
| `ripe-{prefix,rir}-8.8.8.0-24.json` | `…/prefix-overview/data.json?resource=8.8.8.0/24`, `…/rir/data.json?resource=8.8.8.0/24&lod=2` | 200 | Phase 07a, 19:35 CST: `resource` `8.8.8.0/24`, AS15169; RIR ARIN, `ALLOCATED`, US |
| `rdap-ip-172.66.147.243.json` | `https://rdap.arin.net/registry/ip/172.66.147.243` | 200 | Phase 07a, 19:36 CST: Cloudflare (one of example.com's A records). Fetched from ARIN directly because rdap.org timed out at that moment; it is the body rdap.org redirects to. CIDR `172.64.0.0/13` |
| `ripe-prefix-172.66.147.243.json` | `…/prefix-overview/data.json?resource=172.66.147.243` | 200 | Phase 07a, 19:36 CST: announced prefix `172.66.144.0/20`, AS13335, so RDAP and RIPEstat **disagree** (the CIDR row's alternative) |
| `internetdb-8.8.8.8.json` | `https://internetdb.shodan.io/8.8.8.8` | 200 | tags `["pqc"]` |
| `internetdb-tor.json` | `https://internetdb.shodan.io/171.25.193.25` | 200 | DFRI Tor exit relay (from the Tor Project's public bulk exit list); tags `["pqc","tor","self-signed"]` |
| `internetdb-404.json` | `https://internetdb.shodan.io/192.0.2.1` | 404 | `{"detail":"No information available"}` (valid "no data", R9) |
| `internetdb-429.json` | `https://internetdb.shodan.io/1.1.1.1` | 429 | Rate limit after about 40 quick requests from one address; `retry-after: 3582`; ACAO `*` |
| `ipinfo-8.8.8.8.json` | `https://ipinfo.io/8.8.8.8/json` | 200 | No 429 seen during capture; body carries `"readme": "https://ipinfo.io/missingauth"` |
| `dns-a-example.com.json` | `https://dns.google/resolve?name=example.com&type=A` | 200 | Two A records (order varies between queries) |
| `dns-mx-example.com.json` | `…&type=MX` | 200 | Null MX `0 .` (RFC 7505) |
| `dns-ns-example.com.json` | `…&type=NS` | 200 | |
| `dns-a-nxdomain.json` | `https://dns.google/resolve?name=does-not-exist.example&type=A` | 200 | `Status: 3` (NXDOMAIN) |
| `hashlookup-{md5,sha1,sha256}-empty.json` | `https://hashlookup.circl.lu/lookup/{type}/{empty-file hash}` | 200 | Known file (`db: nsrl_legacy`) |
| `hashlookup-notfound.json` | `https://hashlookup.circl.lu/lookup/sha256/000…001` | 404 | `{"message":"Non existing SHA-256"}` |

## CORS headers seen (spec R1 re-check, `Origin: null`)
- `Access-Control-Allow-Origin: *` on rdap.org's 302 and on every registry it redirected to (ARIN, RIPE, APNIC, Verisign, Nominet; some send the header twice, both `*`), on stat.ripe.net, internetdb.shodan.io (200, 404 and 429), ipinfo.io and dns.google.
- `hashlookup.circl.lu`: `Access-Control-Allow-Origin: https://hashlookup.circl.lu` on 200 and 404, so browsers will block it (ADR-0002). Unchanged since Phase 00.

## Other observations
- rdap.org's front end answers **403 with an HTML page** to Node's default `User-Agent` (`node`); curl and a neutral UA get the 302. Browsers send their own UA, so `src/lookup.js` sets no headers; only `scripts/smoke_lookup.mjs` sets one.

Re-capture with the same `curl` command if a provider changes its format, then update the expectations in `tests/lookup.test.mjs`.
