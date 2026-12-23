# Security policy

## Reporting a vulnerability
Please report privately through GitHub: **Security → Report a vulnerability** on this repository. Do not open a public issue for a vulnerability. Expect an acknowledgement within a few days. This is a one-person project with no bounty; supported versions are the latest commit on `main` and the latest release.

If GitHub private reporting is unavailable to you, open a public issue that says only that you have a security report and ask for a private channel; do not include details.

## Baseline (S1–S6, summary)
Full text: `docs/NXI_SPECIFICATION.md` §4.3.
- **S1** No HTML injection: pasted text and API responses are rendered with `textContent` only; no `innerHTML`, `eval` or `new Function`.
- **S2** No request at page load; a click sends only the clicked indicator (or its resolved IP). With "Auto-research" on (default, spec §4.13) the listed IPs, CIDRs and domains are also sent in the background, one at a time, as validated values only (never the pasted text, never hashes or reserved values). Nothing is sent when "Live lookups" is off.
- **S3** Fixed endpoint templates; the value is validated and URL-encoded; `fetch` only in `src/lookup.js`. Requests carry no cookies (`credentials: 'omit'`), no referrer and no custom headers, one at a time, and results stay in memory for the session only.
- **S4** No API keys, analytics, third-party scripts, fonts or CDNs; `localStorage` holds only preferences.
- **S5** External links use `target="_blank" rel="noopener noreferrer"`.
- **S6** No real incident or customer data in the repo; gitleaks runs in CI.

## Threat summary
NXIOC Extractor is a static page opened from `file://` or a static server. It has no backend, account, key or stored data. What it handles, and how:
- **Untrusted pasted text.** Treated as hostile. It is parsed by pure functions and only ever rendered with `textContent`; the pasted text stays in the page and is never sent anywhere (S1, S2).
- **Untrusted API responses.** Every response from the keyless sources is parsed as JSON, normalised field by field and rendered with `textContent`. A malformed answer counts as "source unavailable" and cannot reach the DOM as markup (S1).
- **Card values entering the IOC list.** The card's Add button (ADR-0020, ADR-0022) moves InternetDB hostnames, DNS A records and RDAP/RIPEstat CIDR blocks into the list, and from there into Copy all and the block message on the clipboard. Each value is re-validated with the extractor (`NXI.extract.classify`: a real IP, a domain with an IANA TLD or, on the CIDR row, a valid CIDR); anything else is shown on the card as inert text and never added. Adding makes no request and stores nothing.
- **Request construction.** Endpoints are fixed templates; the IOC value is validated, URL-encoded and never selects the host (S3). A CIDR is sent as its normalised network with one literal `/` before the validated prefix length (rdap.org rejects `%2F`). Broad CIDRs (wider than /16 or /32) are marked `broad` in the list so a block request does not cover more than meant. `scripts/check.mjs` fails the build on `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval`, `new Function`, or `fetch(` outside `src/lookup.js`.
- **Content Security Policy** (meta tag): `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src https:; base-uri 'none'; form-action 'none'`. `connect-src https:` is as wide as it is because rdap.org redirects to many registry servers (ADR-0010). Inline scripts and event handlers are blocked.
- **No keys, no telemetry.** No API key exists in the repository; there are no third-party scripts, fonts or CDNs; `localStorage` holds the three display preferences only (S4). CI runs gitleaks (S6).
- **Outbound links** use a fixed template, the validated raw value and `target="_blank" rel="noopener noreferrer"` (S5). The optional header link accepts only an absolute `http(s)` URL set in the source (ADR-0018).
- **Privacy exposure** is the clicked value (and, with Auto-research on, every listed IP, CIDR and domain) reaching the third-party services listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md); see the README's *Privacy and opsec* for the DNS tip-off risk and the *Live lookups* switch.
- **Out of scope:** a compromised browser, a malicious copy of the repository, and the behaviour of the third-party services themselves.
- **Hostile or oversized responses** are bounded: bodies over 2,000,000 characters count as a failed source, and the card clips values (200 characters) and lists (50 values or 600 characters inline, 500 at most) so a hostile source cannot flood the page (ADR-0021).

Full threat model, with each mitigation's evidence: [docs/NXI_THREAT_MODEL.md](docs/NXI_THREAT_MODEL.md). Hostile-input tests: `tests/hostile.test.mjs`. Browser QA (CSP probe, hostile responses, request audit): [docs/NXI_QA.md](docs/NXI_QA.md).
