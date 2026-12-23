# NXI Phase 08a: Auto-research (prefetch IOC lookups on a cascading timer)

**Model:** Opus 5.5 (`/model claude-opus-5-5`) · **Depends on:** 08 · **Branch:** `phase-08a-auto-research` · **Worktree:** `../nxioc-phase-08a` · **Gate:** review

NXIOC Extractor 1.0.0 is released and in use. Today a card's lookups start only when the analyst clicks a row (S2), so each first click waits several seconds while the sources answer one after another. Nick wants the research to feel instant. With **Auto-research** on (the default), the app researches every IP, CIDR and domain in the list in the background after a paste. It does them one IOC at a time on a cascading timer (default 5 s between IOCs) so the keyless sources' rate limits are not tripped. A click then opens a card that is already filled in. With Auto-research off, the app behaves exactly as 1.0.0 does. This phase was inserted after 08 (the release) because it changes a product rule that the release documented ("requests only on click"). It can run in parallel with Phase 08b (AbuseIPDB launch button), which touches different code.

## Read first
`CLAUDE.md`, `prompts/NXI_shared-instructions.md`, the spec §2.1, §4.1 A5, §4.2 (R6, R8, R9, R10), **§4.3 S2 and S4** (this phase amends both), §4.7 (C2, **C4 InternetDB rate limit**), §4.8 D2, §4.10 F4, §4.12 H5. ADR-0005 (Live lookups toggle), ADR-0015 (queue, `pending`, `abortPending`, domain chain), ADR-0017 (header toggles keep the card open), ADR-0018 (settings at the top of `src/app.js`), ADR-0021 and **ADR-0024** (this phase's decisions). Phase Log entries for 04, 07 and 08. `docs/NXI_ARCHITECTURE.md` (lookup engine, app wiring), `docs/NXI_THREAT_MODEL.md` (T8, T10, T13), `docs/NXI_QA.md`, `docs/NXI_USER-GUIDE.md`, README "Privacy and opsec", "What is live and what is a link-out" and "Known limitations".

## Nick's request (verbatim intent, 2026-12-23 08:07 CST)
> nxioc is working great and has been a great hit.  Right now it appears that the JavaScript 'Researches' The IOCs Once the user has clicked on the.. IOC Row on the right side of the screen.  Can we have the JavaScript proactively search all of the IOCs and pre-populate that data so that the user experience is that the research feels snappy and instant? rather than wait for them to click on the road to do the research?  If that is possible, let's add a radio button that by default is checked on that says auto-perform research and make this the default behavior.  If the user unclicks that radio button, The system will act the same way it does today.  Make the state of that radio button its default behavior easily editable in the Java script as a variable that the user can go in and edit the code if they want to change the default behavior

Intake answers (2026-12-23 08:13 CST):
> When the software is in automatic mode, can we still have it behave automatically, but have it on a cascading timer so that there's a 5 second delay or something like that between each IOC? But it will still research all of them with that work and prevent the rate limiting issue?

Types: "IPs, CIDRs, and Domains". Persistence: "Remember last choice".

Numbered items:
1. **Prefetch.** With Auto-research on, the app researches the listed IOCs in the background, so a click shows a filled card at once.
2. **Cascading timer.** It researches **all** eligible IOCs, one at a time, with a delay between IOCs (default 5 s) to stay under the rate limits.
3. **Types.** IPs, CIDRs and domains (with the domain's resolved IP, R10). **Hashes are not auto-researched**; they still load on click.
4. **Control.** A header control labelled **Auto-research**, checked (on) by default. Off = today's behaviour exactly.
5. **Editable default.** The default is a clearly commented constant at the top of `src/app.js`. The user's last choice is remembered in `localStorage` and wins over the constant once they have toggled it.

## Decisions already made
- [ADR-0024](../docs/NXI_DECISIONS.md#adr-0024-auto-research-prefetch-lookups-on-a-cascading-timer) (intake, 2026-12-23 08:13 CST, Nick): (1) prefetch every eligible IOC on a cascading timer, not a count cap, with the delay in a constant (default 5000 ms); (2) types: IPs, CIDRs and domains, not hashes; (3) a header control, on by default from `AUTO_RESEARCH_DEFAULT` in `src/app.js`, with the last choice remembered as `nxi.auto` in `localStorage`; (4) **Live lookups OFF always wins**: no request of any kind, as today (ADR-0005); (5) S2 is amended: with Auto-research on, listed IOCs leave the page without a click, and the header notice must say so.
- ADR-0005, ADR-0015 (one global queue, one request in flight, 250 ms gap, 8 s timeout, session cache, `abortPending`) and R6 (reserved addresses and ranges never leave the page) apply unchanged.

## Goal
Nick pastes `samples/NXI_mixed-sample.txt`. Within about a second the first IP's lookups start. After that, one IOC is researched about every 5 s, in list order (IPs, Networks (CIDR), Domains), and a small progress cue shows something like `Auto-research 3/14`. He clicks an IP that has already been researched: the card is complete at once and DevTools shows no new request. He clicks one that has not been reached yet: it jumps the queue and loads as today. Hashes make no request until clicked. He unticks Auto-research and pastes again: no request until a click (1.0.0 behaviour). He reloads and the control is still off. Turning Live lookups off stops everything immediately.

## What exists (verified 2026-12-23 08:13 CST; re-check before relying on it)
- `src/lookup.js`:
  - `config = { gapMs: 250, timeoutMs: 8000, maxResponseChars: 2000000 }` (`lookup.js:7`); a single FIFO `queue`, `pump()`/`step()` (`lookup.js:366`, `:372`) with one request in flight and `gapMs` between requests.
  - `run(ioc, onUpdate, opts)` (`lookup.js:549`) already does everything a prefetch needs: it validates (`VALID`), skips `live-off`, `reserved` (IPs and CIDRs, R6) and `invalid` without caching, creates a cached record (`createRecord`, `:520`), calls `onUpdate` once synchronously and then after every source, and **calls `prioritize(value)`** when the record is not done, which moves that IOC's jobs (and its domain child's) to the front. `onUpdate` may be omitted (`safeCall` ignores a non-function). So `run(ioc, null, { live: true })` is a background lookup, and a later click on the same value reuses the record and jumps the queue.
  - Domain chain (`resolveChild`, `:507`): the first public A record becomes its own cached IP record and its jobs are inserted after the domain's. A domain's record is `done` only when its child is done (`finishIfDone`).
  - `abortPending()` (`:578`) empties the queue, aborts the request in flight and forgets unfinished records. It is called when Live lookups is switched off (`app.js:717`).
  - The InternetDB source (`lookup.js:277`) maps 404 to `empty`. Any other non-2xx, **429 included**, becomes `unavailable` with no reason kept, so callers cannot tell a rate limit apart from other failures today. ipinfo 401/403/429 is `hidden` (an expected keyless limit, R9).
  - Test hooks: `configure`, `_stats` (`queued`, `requests`, `cached`…), `_reset`.
- `src/app.js`:
  - Settings block at the top (`CUSTOM_LINK_LABEL`, `CUSTOM_LINK_URL`, `PREAMBLE`, `VERSION`), with comments for a non-programmer (ADR-0018 pattern).
  - `KEYS = { theme, sound, live }` (`app.js:23`); `bindBooleanPref(button, key, defaultValue, icons)` (`app.js:62`) reads a saved `'true'`/`'false'`, else the default, keeps `aria-pressed` in step and writes on click. `NXI.prefs = { live, sound }` (`app.js:692`).
  - `bindMemo` (`app.js:495`): 150 ms debounce, `NXI.extract.extract(memo.value)` → `list.show(found)`; an emptied memo clears added IOCs. Added IOCs (ADR-0020) live in `createAdded()` and are listed after the extracted rows of their group.
- `src/card.js`: `open()` (`card.js:751`) calls `NXI.lookup.run(ioc, state.listener, { live: liveOn() })`, so a prefetched record renders from the cache at once (R8).
- `index.html`: `#notice` reads "Clicking an IOC queries Google DNS, Shodan InternetDB, RIPEstat, RDAP registries, ipinfo and CIRCL. Pasted text never leaves this page." The header `.toggles` group holds `#toggle-live`, `#toggle-sound`, `#toggle-theme` (`button.toggle`, `aria-pressed`). Clicks on `.toggles` keep an open card (ADR-0017 #1).
- `scripts/check.mjs:90`: the storage-key gate allows only `nxi.theme`, `nxi.sound`, `nxi.live`, so it must learn `nxi.auto`. `tests/shell.test.mjs` pins the header shape and the notice.
- Docs promising "only on click" that must change: spec S2, README (privacy/opsec, live vs link-out), `docs/NXI_USER-GUIDE.md`, `docs/NXI_THREAT_MODEL.md` T8 and T13, SECURITY (boundary text, if it says so), the Definition of done line "only on click" (leave the ticked 1.0.0 history as it is, and add a note).

## Tasks
1. **Settings** (`src/app.js`, settings block, commented for a non-programmer):
   - `const AUTO_RESEARCH_DEFAULT = true;`: the control's state on first use. The comment explains that once a user toggles it, their choice is kept in this browser (`nxi.auto`) and wins over this line; to make an edited default take effect again, clear the site's storage or toggle it back.
   - `const AUTO_RESEARCH_DELAY_MS = 5000;`: the pause between one IOC's research finishing and the next one starting. Values below `1000` are raised to `1000`, and anything that is not a finite number falls back to `5000` (document both in the comment). The comment mentions the InternetDB rate limit (C4) as the reason for the default.
2. **Background scheduler** (default: in `src/lookup.js`, which owns the queue; `fetch` stays only there, S3):
   - `NXI.lookup.prefetch(iocs, { delayMs })` replaces the background list with `iocs` (eligible types only: `ipv4`, `ipv6`, `cidr`, `domain`). It skips values that are already cached, reserved or invalid without spending a delay slot. `NXI.lookup.cancelPrefetch()` stops it. `NXI.lookup.prefetchStatus()` returns `{ active, done, total, paused, reason }` for the UI and tests.
   - **Cascading timing:** only one background IOC at a time. The next one starts `delayMs` after the previous IOC's record is `done` (for a domain, after its resolved IP too), and only when the global queue is idle, so a clicked card's jobs never wait behind a background IOC's jobs. The first IOC starts after a short settle time (default 1000 ms after the last list change, an internal constant), so typing does not research half-typed fragments.
   - **Clicks win:** a click goes through `run()` as today and jumps the queue. If the clicked value is in the background list and not yet started, it is removed from the list (it is being researched now). The request already in flight is not aborted.
   - **Re-extraction:** each new list (paste, edit, Add, ✕) calls `prefetch` again with the current list in list order: IPs, CIDRs, domains, then added rows in list order (they are listed IOCs too). Values no longer listed are dropped from the background list, not from the cache. A background IOC already in flight finishes and fills the cache.
   - **Rate-limit guard:** record HTTP 429 from InternetDB distinctly (for example `entry.rateLimited = ['internetdb']`, or a status the scheduler can read; it still renders as `unavailable`, R9). On the first InternetDB 429, auto-research **pauses for the rest of the page session** (`paused: true, reason: 'rate-limit'`), queues nothing more and says so in the progress cue ("Auto-research paused: Shodan rate limit"). Clicks still work. ipinfo's `hidden` 401/403/429 is expected and does **not** pause. Record the choice in the ADR-0024 addendum. A retry after `retry-after` is out of scope.
   - **Live lookups off** (`abortPending`) also cancels the prefetch. Turning Live back on with Auto-research on restarts it from the current list.
   - **Memo emptied**: cancel (the cache stays, as today).
   - The scheduler must be testable without real time: use the module's `timers()` so `node:vm` tests can drive fake timers. Extend `configure`, `_stats` and `_reset` as needed.
3. **Header control** (`index.html`, `src/app.js`, `src/styles.css`):
   - A `button.toggle#toggle-auto` labelled **Auto-research**, placed right after `#toggle-live`, with `aria-pressed` bound by `bindBooleanPref(…, KEYS.auto = 'nxi.auto', AUTO_RESEARCH_DEFAULT)`. Nick said "radio button … checked". A lone radio button cannot be unchecked, so use the existing toggle pattern (checkbox semantics) and give it a visible checked cue (for example a ✓ / empty-box glyph that changes with the state), so it reads as checked or unchecked at a glance in both themes. `title` and the accessible name say what it does: "Auto-research: look up listed IPs, CIDRs and domains in the background, one every 5 s".
   - While Live lookups is off, the control shows as disabled (`aria-disabled="true"`, muted, still focusable) with a title explaining why. Its own state is kept.
   - A **progress cue** that does not interrupt screen readers: default a short count inside or beside the control (`3/14`), or the paused text, hidden when idle and all done. It must not use `#status`'s `aria-live` for every tick. Announce once on pause.
   - It sits inside `.toggles`, so pointerdown on it keeps an open card (ADR-0017 #1, no change needed; verify).
   - `NXI.prefs.auto` is exposed like `live` and `sound`.
4. **Wiring** (`src/app.js`): after each `list.show(found)` (and after Add/✕ re-renders), if `NXI.prefs.live.on && NXI.prefs.auto.on`, call `NXI.lookup.prefetch(currentListIocs, { delayMs: AUTO_RESEARCH_DELAY_MS })`, else `cancelPrefetch()`. Toggling Auto-research off cancels the prefetch at once (an IOC in flight may finish; nothing new starts). Toggling it on starts from the current list. Toggling Live off calls `abortPending` (already) and cancels.
5. **Notice** (`index.html` default text, updated by `app.js` when the state changes, `textContent` only): with Live on and Auto-research on, for example "Pasting starts background lookups of IPs, CIDRs and domains (one every 5 s) at Google DNS, Shodan InternetDB, RIPEstat, RDAP registries and ipinfo; clicking a hash also queries CIRCL. Pasted text never leaves this page; only the IOCs do." With Auto-research off, keep the 1.0.0 text. With Live off: "Live lookups are off: nothing leaves this page." Use the real delay value in the text.
6. **Privacy docs and threat model:** spec amendment §4.13 (amends S2 and S4; records the scheduler, the types, the pause rule and the notice). README "Privacy and opsec": auto-research sends every listed IP, CIDR and domain without a click, and a domain's DNS lookup can tip off an attacker who watches its nameservers (T10). Untick Auto-research, or turn Live lookups off, for sensitive cases. Threat model: T8 (leakage) and T10 (tip-off) now cover auto-research, T13 adds `nxi.auto`. Optionally add a new T17, "background requests the analyst did not ask for", with mitigations: notice, control, Live off wins, reserved skipped, hashes excluded, rate-limit pause.
7. **Quality gates:** `scripts/check.mjs` storage gate allows `nxi.auto`; no new `fetch(` outside `lookup.js`. Update `tests/shell.test.mjs` for the new control and the notice. Browser QA with `scripts/qa_browser.mjs` (extend it if needed) in **Chromium and Brave** over `file://`:
   - (a) Auto on: paste the sample. Requests start after the settle time. Background IOCs never overlap, at least `delayMs` passes between one IOC's last response and the next IOC's first request, there are no CIRCL requests, and reserved IOCs make 0 requests.
   - (b) Clicking a researched IOC: 0 new requests, card complete on first paint.
   - (c) Clicking an unreached IOC: its requests go next.
   - (d) Auto off: 0 requests on paste (the 1.0.0 static check passes).
   - (e) Reload keeps the choice.
   - (f) Live off mid-run: in-flight request aborted, nothing more.

   Use a shortened delay (for example 1500 ms) for the long runs, and do at least one run at the real 5000 ms over 4 or more IOCs. Do **not** deliberately burn the InternetDB rate limit. Test the pause with a fixture or a stubbed 429. Record everything in a new `docs/NXI_QA.md` section.

## Out of scope
Auto-researching hashes (Nick excluded them; CIRCL is CORS-blocked anyway, ADR-0002). Retrying after a rate limit or reading `retry-after`. Per-row "researched" or indicator dots in the list (a possible follow-up: raise `/phase-add`). Showing results anywhere but the card. Changing the per-request gap or timeout. Persisting results across reloads (S4: never). The AbuseIPDB launch button (Phase 08b).

## Tests
`node --test tests/` (report counts), `node scripts/check.mjs`, `node scripts/contrast.mjs` (if the control gets a new colour pair), `node scripts/update_tlds.mjs --check`. New or updated tests with fake timers and stubbed `fetch`:
- order (IPs, CIDRs, domains, added) and skipping (hashes, reserved, invalid, cached);
- one background IOC at a time, with the delay measured from `done`, including a domain plus its resolved IP;
- the settle delay; a click jumping ahead and leaving the background list;
- re-extraction replacing the list; cancel on Auto off, Live off and emptied memo; restart on Live on;
- InternetDB 429 pauses but ipinfo 429 does not;
- the delay constant's clamping;
- `bindBooleanPref` with `AUTO_RESEARCH_DEFAULT` and a saved `nxi.auto`;
- the notice text in each state; no request when Live is off (whatever Auto-research says);
- `check.mjs` storage-key gate including `nxi.auto`.

CI green.

## Acceptance criteria
- Header shows **Auto-research**, checked by default. `AUTO_RESEARCH_DEFAULT` and `AUTO_RESEARCH_DELAY_MS` sit in the commented settings block at the top of `src/app.js`. Editing the default changes a fresh browser's state; a toggled choice survives reload (`nxi.auto`).
- With it on, pasting the sample researches every IP, CIDR and domain one at a time, at least the configured delay apart, with a visible progress cue. Hashes and reserved values make no request.
- A click on a researched IOC opens a complete card with 0 new requests. A click on an unreached IOC is served next.
- With it off, pasting makes 0 requests: identical to 1.0.0.
- Live lookups off stops and prevents all requests. An InternetDB 429 pauses auto-research with a visible note.
- The notice states what is sent in each state. Spec §4.13, threat model, README and user guide are updated. `docs/NXI_QA.md` holds the Chromium and Brave evidence. All tests and gates pass.
- Nick reviews the control and the snappy cards (Gate: review).

## Phase-specific docs
Spec amendment §4.13 (amends S2, S4; auto-research rules), ADR-0024 addendum (scheduler placement, settle time, delay clamping, the 429 pause rule, the control's checked cue, the progress cue), README (Using it, Privacy and opsec, live vs link-out, Known limitations: "auto-research may still meet a rate limit on very long lists; it pauses"), `docs/NXI_USER-GUIDE.md` (the control, how to change the default in `src/app.js`, how to clear the remembered choice), `docs/NXI_ARCHITECTURE.md` (scheduler), `docs/NXI_THREAT_MODEL.md`, `docs/NXI_QA.md`, SECURITY (if the boundary text says "only on click"), CHANGELOG `[Unreleased]` (Added, Changed: privacy behaviour). QA screenshots `docs/qa/NXI_phase08a-*.jpg` (the control on and off in both themes, a card opened instantly). No version bump and no release here; a 1.1.0 release would be its own phase.

Then the standard close-out checklist.
