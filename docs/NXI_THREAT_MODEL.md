# NXI: NXIOC Extractor threat model

**Recorded:** 2026-12-15 18:54 CST (Phase 07). **Evidence:** `docs/NXI_QA.md`, `tests/hostile.test.mjs`, `scripts/check.mjs`. **Baseline:** spec §4.3 (S1–S6), R18 (CSP).

## 1. System
A static page (`index.html` + classic scripts in `src/`) opened from `file://` or any static server. No backend, account, key, cookie or stored data. Pasted text is parsed in the page; a click on an IOC sends that one value to fixed keyless HTTPS endpoints; launch buttons open VirusTotal or IPinfo in a new tab.

## 2. Assets
| Asset | Why it matters |
|---|---|
| Pasted text (alerts, emails, logs) | May hold internal hostnames, user names, incident details. Must never leave the page. |
| Analyst opsec | Lookups reveal what is being investigated to the third parties, and a domain lookup can tip off its owner through DNS. |
| Integrity of what is shown | A SOC analyst acts on the card and the block message; false data or a forged verdict could cause a wrong block or a missed one. |
| The analyst's browser session | Script running in the page could read the clipboard flow, other pasted text, or navigate the user. |

## 3. Trust boundaries
1. **Paste → page.** Untrusted text from anywhere.
2. **Page → keyless APIs** (Google DNS, rdap.org, RIPEstat, InternetDB, ipinfo, CIRCL) and **API responses → page**: untrusted JSON.
3. **rdap.org redirects → registry RDAP servers** (ARIN, RIPE, APNIC, Verisign, …): the final host is chosen by rdap.org, not by us.
4. **Page → clipboard:** row copies, the card's Copy, Copy all and the block message (ADR-0019). Whatever is copied is pasted into tickets, chats or firewall consoles.
5. **Card → IOC list:** InternetDB hostnames, DNS A records and RDAP/RIPEstat CIDR blocks (Phase 07a, ADR-0022) enter the list through the card's Add button, and from there the block message and Copy all (ADR-0020). Third-party data crosses into analyst output here.
6. **Page → launch links:** new tabs on VirusTotal and IPinfo; the optional header link (ADR-0018).
7. **`localStorage`:** persisted across sessions on this machine.

## 4. Threats, mitigations and evidence
| # | Threat (boundary) | Mitigation | Evidence |
|---|---|---|---|
| T1 | HTML or script injection through pasted text (1) | Pure extraction returns only validated IPs, domains and hashes (charset `[0-9a-z.:-]`); every DOM node is built with `createElement` + `textContent` (S1); memo is a plain `<textarea>`. CSP `script-src 'self'` blocks inline scripts and handlers even if markup ever reached the DOM. | `check.mjs` forbidden-API gate; `hostile.test.mjs` "hostile paste"; QA §6 CSP probe (inline script, inline handler and remote script all blocked). |
| T2 | HTML or script injection through API JSON fields, e.g. an RDAP vcard `fn` of `<img onerror>` (2, 3) | Normalisers pick known fields and coerce to strings/numbers; card renders with `textContent` only; CSP as T1. | QA §6 hostile responses: no script ran, no `<img>` created, markup shown as text; `hostile.test.mjs`. |
| T3 | CSS injection (1, 2) | No `style` attribute or stylesheet is ever built from data; CSP `style-src 'self'` (no inline styles). Positions are numbers written to `style.left/top`. | `check.mjs` CSP gate; code review of `card.js` `place()`. |
| T4 | Prototype pollution from JSON (2) | `JSON.parse` makes `__proto__` an own data property; normalisers read fixed keys only and build fresh objects; `mergeSection` writes only normaliser field names. | `hostile.test.mjs` "prototype pollution" (`__proto__` and `constructor.prototype` keys; `Object.prototype` untouched); QA §6 in both browsers. |
| T5 | Oversized or hostile responses: huge bodies, 10,000-element arrays, multi-KB strings that freeze or flood the card (2, 3) | 8 s timeout per request (R8); bodies over 2,000,000 characters are a failed source, not parsed; `uniq` is linear (`Set`); the card clips each value to 200 characters, shows ≤ 50 values or 600 characters inline, ≤ 500 behind "N more" and counts the rest; the indicators strip lists ≤ 6 tags then "+N more tags" (ADR-0021). | `hostile.test.mjs` (5,000-char fields, 10,000 ports, 100,000-port normalise < 500 ms, oversized body); QA §6 before/after (55,257 px → 2,799 px card). |
| T6 | Link-target abuse: a value escaping the launch-URL template, `javascript:` links, reverse tabnabbing (6) | Links built only from fixed `https://` templates and the extractor's validated value, URL-encoded per path segment (`/`, `?`, `#` encoded; a CIDR's single literal `/` is rebuilt from `NXI.extract.cidrNetwork`'s validated digits, never copied from the value, Phase 07a); `target="_blank" rel="noopener noreferrer"`; header link accepts only absolute `http(s)` URLs from the source file. | `hostile.test.mjs` "launch links"; `links.test.mjs`; QA §4 (`window.opener === null`, empty referrer). |
| T7 | Request forgery to arbitrary hosts (2) | `fetch` only in `src/lookup.js`, fixed host per source; the value never selects the host; `connect-src https:` (wide only because of rdap.org redirects, ADR-0010). | `check.mjs` fetch gate; source table in `lookup.js`. |
| T8 | Leakage of the pasted text (1, 2) | No request on load, paste or any non-card interaction (S2); a lookup sends only the clicked value or its first public A record; reserved addresses never leave the page (R6). | QA §2 (0 requests in all three runs); `lookup.test.mjs` skips. |
| T9 | Leakage via Referer or cookies (2, 6) | `fetch` with `referrerPolicy: 'no-referrer'`, `credentials: 'omit'`; launch links `noreferrer`. Over `file://` the origin is `null` anyway. | `lookup.test.mjs` fetch options; QA §4 empty `document.referrer`. |
| T10 | DNS tip-off: resolving an attacker's domain makes Google's resolvers query its authoritative nameservers (2) | Documented in README *Privacy and opsec*; **Live lookups** switch (default ON, ADR-0005) makes cards fully offline; launch buttons still work. | README; `card.test.mjs` live-off note; QA §2. |
| T11 | Third-party values reaching the block message (5, 4) | Add re-validates every value with `NXI.extract.classify` (real IP or IANA-TLD domain, ≤ 253 chars; on the CIDR row only a valid CIDR, Phase 07a); markup, over-long names and non-CIDR "alternatives" are shown but never offered; added rows carry a visible "added" marker with provenance (card, field and, for CIDRs, the source), so the analyst can tell them apart before copying. Nothing is added without a click. | `hostile.test.mjs` "hostile hostnames"; `cidr.test.mjs` (5,000-character and markup CIDR alternatives, bad lengths); `app.test.mjs`; QA §8 (06b items), QA §11 (07a). |
| T12 | Clipboard misuse (4) | Copies happen only inside a user gesture, write plain text only (`navigator.clipboard.writeText` or the `execCommand` fallback on an off-screen read-only textarea that is removed afterwards), in the shown Raw/Defanged form; nothing is read from the clipboard. | `app.test.mjs` clipboard paths; Phase 06a QA. |
| T13 | `localStorage` contents (7) | Only `nxi.theme`, `nxi.sound`, `nxi.live`; never IOCs, text or results (S4); selection and added IOCs are memory-only. | `check.mjs` storage-key gate; QA §2 (`localStorage` keys after a full session). |
| T14 | Forged verdicts / misleading UI (2) | No score or verdict is ever computed; the strip is labelled "Indicators" with its reasons; values that disagree between sources are shown side by side (C2); "unavailable from keyless source" instead of guesses. | `card.test.mjs` (no "score/verdict/malicious/clean"); ADR-0014. |
| T16 | A broad range entering a block message (5, 4): a CIDR such as `172.64.0.0/13` (524,288 addresses, a CDN's whole allocation) or `0.0.0.0/0` copied into a firewall request blocks far more than the analyst meant (Phase 07a) | Every CIDR row's tooltip states its size; ranges wider than /16 (IPv4) or /32 (IPv6) carry a visible `broad` marker with the size in its title and screen-reader text (neutral, not a verdict); nothing is added or ticked without a click, and an added range carries its source; `0.0.0.0/0` and `::/0` are reserved ("unspecified") and never looked up. | `cidr.test.mjs` (`cidrSize`, thresholds, reserved `/0`); QA §11 (broad marker in both browsers). |
| T15 | Supply chain (third-party code, fonts, CDNs) | None: no dependencies, no `package.json` dependencies, no remote assets; CI actions pinned by SHA; gitleaks in CI. | Licence audit (QA, Phase 07 log); `check.mjs` dependency gate; `.github/workflows`. |

## 5. Residual risks (accepted)
- **Third parties see the clicked value and the analyst's IP.** Inherent to live lookups; mitigated only by the Live lookups switch.
- **`connect-src https:` is broad.** Needed for rdap.org's redirects; injection is still blocked by S1 and `script-src 'self'`, so no attacker-controlled script can use it.
- **A registry or source can return false data.** Shown with its source and never merged; the analyst decides.
- **A hostile card is still long** (about 3.5 screens in the all-fields-hostile worst case) but bounded, scrollable inside the card, and never freezes the page.
- **Out of scope:** a compromised browser or extension, a tampered copy of the repository, the services' own security and logging.
