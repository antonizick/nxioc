# Security policy

## Reporting a vulnerability
Please report privately through GitHub: **Security → Report a vulnerability** on this repository. Do not open a public issue for a vulnerability. Expect an acknowledgement within a few days.

## Baseline (S1–S6, summary)
Full text: `docs/NXI_SPECIFICATION.md` §4.3.
- **S1** No HTML injection: pasted text and API responses are rendered with `textContent` only; no `innerHTML`, `eval` or `new Function`.
- **S2** No request during extraction or page load; a click sends only the clicked indicator (or its resolved IP), and nothing when "Live lookups" is off.
- **S3** Fixed endpoint templates; the value is validated and URL-encoded; `fetch` only in `src/lookup.js`. Requests carry no cookies (`credentials: 'omit'`), no referrer and no custom headers, one at a time, and results stay in memory for the session only.
- **S4** No API keys, analytics, third-party scripts, fonts or CDNs; `localStorage` holds only preferences.
- **S5** External links use `target="_blank" rel="noopener noreferrer"`.
- **S6** No real incident or customer data in the repo; gitleaks runs in CI.
