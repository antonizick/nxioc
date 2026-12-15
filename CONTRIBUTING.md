# Contributing

- **Vanilla only.** HTML, CSS and JavaScript as classic scripts opened from `file://`. No frameworks, no build step, no npm dependencies, no CDNs or web fonts, no ES modules.
- **Checks.** Before a pull request: `node --test tests/` and `node scripts/check.mjs` (both arrive in Phase 02; CI skips them until they exist).
- **Commits.** [Conventional Commits](https://www.conventionalcommits.org/): `feat(extract): …`, `fix(card): …`, `docs: …`, `test: …`.
- **Safe DOM.** Build nodes with `createElement` and `textContent`; never `innerHTML`.
- **Test data.** Documentation ranges, `example.com` and well-known public infrastructure only. Never real incident data.
- Read `CLAUDE.md` and `docs/NXI_SPECIFICATION.md` (the Amendments override earlier sections) before larger changes.
