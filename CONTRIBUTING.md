# Contributing

- **Vanilla only.** HTML, CSS and JavaScript as classic scripts opened from `file://`. No frameworks, no build step, no npm dependencies, no CDNs or web fonts, no ES modules.
- **Checks.** Before a pull request: `node --test tests/` and `node scripts/check.mjs` (plus `node scripts/contrast.mjs` after touching colours); CI runs all three.
- **TLD snapshot.** `src/tlds.js` is generated: run `node scripts/update_tlds.mjs` to refresh it from IANA (and commit the result), or `node scripts/update_tlds.mjs --check` to see whether it is stale. Both need network, so CI does not run them; do it by hand before a release. Never edit `src/tlds.js` by hand.
- **Commits.** [Conventional Commits](https://www.conventionalcommits.org/): `feat(extract): …`, `fix(card): …`, `docs: …`, `test: …`.
- **Safe DOM.** Build nodes with `createElement` and `textContent`; never `innerHTML`.
- **Test data.** Documentation ranges, `example.com` and well-known public infrastructure only. Never real incident data.
- Read `CLAUDE.md` and `docs/NXI_SPECIFICATION.md` (the Amendments override earlier sections) before larger changes.
