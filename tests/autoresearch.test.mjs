// NXI autoresearch.test.mjs: Phase 08a auto-research (ADR-0024, spec §4.13): the background scheduler in lookup.js
// (order, skipping, one IOC at a time, delay from "done", settle time, clicks, re-extraction, cancel, 429 pause) and the
// app.js settings, notice, targets, progress cue and header control. Fake fetch and a virtual clock; no network.
// Fixtures use documentation ranges, example domains and well-known public infrastructure only (S6).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { loadNXI, fakeClock, fakeFetch } from './helpers.mjs';

const fx = (name) => JSON.parse(readFileSync(new URL(`fixtures/${name}.json`, import.meta.url), 'utf8'));
const ok = (name) => ({ status: 200, body: fx(name) });
const LAT = 40;
const SHA256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
const CHILD = '104.20.23.154'; // first A record in the example.com fixture
const DOMAIN_ROUTES = [['https://dns.google/resolve?name=example.com&type=A', ok('dns-a-example.com')]];

function setup(routes = [], extraFiles = [], globals = {}) {
  const clock = fakeClock();
  const ff = fakeFetch(clock, routes, LAT);
  const NXI = loadNXI(['tlds.js', 'extract.js', 'links.js', 'lookup.js', ...extraFiles], {
    fetch: ff.fetch, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout, AbortController, ...globals,
  });
  return { NXI, L: NXI.lookup, clock, ff };
}
const ip = (value, extra) => ({ value, type: value.includes(':') ? 'ipv6' : 'ipv4', ...extra });
const dom = (value) => ({ value, type: 'domain' });
const net = (value) => ({ value, type: 'cidr' });

// Which IOC a request belongs to (a domain's resolved IP counts as the domain's research).
function owner(url, values) {
  const u = decodeURIComponent(url);
  if (u.includes(CHILD)) return 'example.com';
  return values.find((v) => new RegExp(`[/=]${v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:[/&]|$)`).test(u)) || u;
}
function spans(log, values) {
  const out = [];
  log.forEach((r) => {
    const k = owner(r.url, values);
    let s = out.find((x) => x.k === k);
    if (!s) out.push((s = { k, first: r.at, last: r.at, n: 0 }));
    s.last = r.at; s.n++;
  });
  return out;
}
// Advance the virtual clock to `ms` by running a no-op timer there (partial run).
const at = (clock, ms, fn) => clock.setTimeout(fn || (() => {}), ms);

// ---------------------------------------------------------------- scheduler (lookup.js)
test('prefetch: list order kept; hashes, reserved, invalid, duplicates and cached values skipped', async () => {
  const { L, clock, ff } = setup(DOMAIN_ROUTES);
  L.run(ip('1.1.1.1'), null, { live: true });
  await clock.runAll();
  ff.log.length = 0;
  const s0 = L.prefetch([
    { value: SHA256, type: 'sha256' }, ip('10.0.0.1'), ip('192.0.2.7', { reserved: 'documentation' }), ip('8.8.8.8'),
    ip('1.1.1.1'), dom('example.com'), net('8.8.8.0/24'), net('10.0.0.0/8'), ip('not-an-ip'), ip('8.8.8.8'),
  ], { delayMs: 1000 });
  assert.deepEqual({ ...s0 }, { active: true, done: 1, total: 4, paused: false, reason: null }, '1.1.1.1 is already cached');
  await clock.runAll();
  const order = spans(ff.log, ['8.8.8.8', '1.1.1.1', 'example.com', '8.8.8.0/24']).map((s) => s.k);
  assert.deepEqual(order, ['8.8.8.8', 'example.com', '8.8.8.0/24']);
  assert.ok(!ff.log.some((r) => /hashlookup|10\.0\.0|192\.0\.2/.test(r.url)), 'no hash, reserved or invalid request');
  assert.ok(!ff.log.some((r) => r.url.includes('1.1.1.1')), 'cached value not requested again');
  assert.deepEqual({ ...L.prefetchStatus() }, { active: false, done: 4, total: 4, paused: false, reason: null });
});

test('one background IOC at a time; the next starts delayMs after the previous is done (domain incl. its IP)', async () => {
  const { L, clock, ff } = setup(DOMAIN_ROUTES);
  const values = ['8.8.8.8', 'example.com', '1.1.1.1'];
  L.prefetch([ip('8.8.8.8'), dom('example.com'), ip('1.1.1.1')], { delayMs: 3000 });
  await clock.runAll();
  assert.equal(ff.stats().maxInFlight, 1);
  const s = spans(ff.log, values);
  assert.deepEqual(s.map((x) => [x.k, x.n]), [['8.8.8.8', 5], ['example.com', 9], ['1.1.1.1', 5]], 'domain: 4 DNS/RDAP + 5 for its IP');
  assert.ok(s[0].first >= 1000, `settle time before the first request (${s[0].first})`);
  for (let i = 1; i < s.length; i++) {
    const gap = s[i].first - (s[i - 1].last + LAT);
    assert.ok(gap >= 3000, `${s[i].k} started ${gap} ms after ${s[i - 1].k} was done`);
    assert.ok(gap < 3000 + 300, `and not much later (${gap})`);
  }
});

test('settle time restarts on every list change, so half-typed lists are not researched', async () => {
  const { L, clock, ff } = setup();
  L.prefetch([ip('8.8.8.')].filter(Boolean), { delayMs: 1000 }); // invalid fragment: nothing to do
  at(clock, 600, () => L.prefetch([ip('8.8.8.8')], { delayMs: 1000 }));
  at(clock, 1400, () => L.prefetch([ip('8.8.8.8'), ip('1.1.1.1')], { delayMs: 1000 }));
  await clock.runAll();
  assert.equal(ff.log[0].at, 2400, 'first request 1000 ms after the last list change');
  assert.ok(!ff.log.some((r) => r.url.endsWith('8.8.8.')));
});

test('a click jumps ahead of background work, and its value leaves the background list', async () => {
  const { L, clock, ff } = setup();
  const values = ['8.8.8.8', '1.1.1.1', '193.0.6.139'];
  L.prefetch(values.map((v) => ip(v)), { delayMs: 2000 });
  let clicked = null;
  at(clock, 1100, () => { clicked = L.run(ip('193.0.6.139'), null, { live: true }); }); // 8.8.8.8 is in flight
  await clock.runAll();
  const urls = ff.log.map((r) => owner(r.url, values));
  assert.equal(urls[0], '8.8.8.8');
  assert.deepEqual(urls.slice(1, 6), Array(5).fill('193.0.6.139'), 'the clicked IOC is served next');
  assert.equal(urls.filter((k) => k === '193.0.6.139').length, 5, 'and never researched again in the background');
  assert.equal(urls[urls.length - 1], '1.1.1.1');
  assert.equal(clicked.status, 'done');
  assert.equal(ff.stats().maxInFlight, 1, 'the request in flight was not aborted or doubled');
});

test('the background waits for an idle queue: a click during the delay goes first', async () => {
  const { L, clock, ff } = setup();
  L.prefetch([ip('8.8.8.8'), ip('1.1.1.1')], { delayMs: 1000 });
  at(clock, 2900, () => L.run(ip('193.0.6.139'), null, { live: true })); // 8.8.8.8 done at 2200; delay ends at 3200
  await clock.runAll();
  const s = spans(ff.log, ['8.8.8.8', '1.1.1.1', '193.0.6.139']);
  assert.deepEqual(s.map((x) => x.k), ['8.8.8.8', '193.0.6.139', '1.1.1.1']);
  assert.ok(s[2].first > s[1].last + LAT, 'background resumes only after the click is finished');
});

test('re-extraction replaces the list: dropped values are not researched; the one in flight finishes', async () => {
  const { L, clock, ff } = setup();
  L.prefetch([ip('8.8.8.8'), ip('1.1.1.1')], { delayMs: 1000 });
  at(clock, 1100, () => L.prefetch([ip('193.0.6.139'), ip('8.8.8.8')], { delayMs: 1000 }));
  await clock.runAll();
  const s = spans(ff.log, ['8.8.8.8', '1.1.1.1', '193.0.6.139']);
  assert.deepEqual(s.map((x) => [x.k, x.n]), [['8.8.8.8', 5], ['193.0.6.139', 5]]);
  assert.equal(L._stats().cached, 2);
});

test('cancelPrefetch: nothing new starts (the IOC in flight finishes); abortPending stops everything; restart works', async () => {
  const a = setup();
  a.L.prefetch([ip('8.8.8.8'), ip('1.1.1.1')], { delayMs: 1000 });
  at(a.clock, 1100, () => a.L.cancelPrefetch());
  await a.clock.runAll();
  assert.deepEqual(spans(a.ff.log, ['8.8.8.8', '1.1.1.1']).map((x) => [x.k, x.n]), [['8.8.8.8', 5]]);
  assert.equal(a.L.prefetchStatus().active, false);

  const b = setup([['https://rdap.org/ip/8.8.8.8', 'hang']]);
  b.L.configure({ timeoutMs: 60000 });
  b.L.prefetch([ip('8.8.8.8'), ip('1.1.1.1')], { delayMs: 1000 });
  at(b.clock, 1100, () => b.L.abortPending()); // Live lookups switched off mid-run
  await b.clock.runAll();
  assert.equal(b.ff.log.length, 1, 'the in-flight request was aborted and nothing else was sent');
  assert.equal(b.L._stats().cached, 0);
  assert.equal(b.L.prefetchStatus().active, false);
  // Live back on: app.js calls prefetch again with the current list.
  b.L.prefetch([ip('1.1.1.1')], { delayMs: 1000 });
  await b.clock.runAll();
  assert.equal(b.ff.log.filter((r) => r.url.includes('1.1.1.1')).length, 5);
});

test('an emptied list cancels; prefetch([]) is inactive and sends nothing', async () => {
  const { L, clock, ff } = setup();
  L.prefetch([ip('8.8.8.8')], { delayMs: 1000 });
  at(clock, 500, () => L.prefetch([], { delayMs: 1000 }));
  await clock.runAll();
  assert.equal(ff.log.length, 0);
  assert.deepEqual({ ...L.prefetchStatus() }, { active: false, done: 0, total: 0, paused: false, reason: null });
});

test('an InternetDB 429 pauses auto-research for the session; clicks still work; ipinfo 429 does not pause', async () => {
  const { L, clock, ff } = setup([['https://internetdb.shodan.io/8.8.8.8', { status: 429, body: fx('internetdb-429') }]]);
  const seen = [];
  L.onPrefetch((s) => seen.push({ ...s }));
  L.prefetch([ip('8.8.8.8'), ip('1.1.1.1')], { delayMs: 1000 });
  await clock.runAll();
  assert.equal(ff.log.filter((r) => r.url.includes('1.1.1.1')).length, 0, 'nothing more queued after the 429');
  const st = L.prefetchStatus();
  assert.equal(st.paused, true);
  assert.equal(st.reason, 'rate-limit');
  assert.ok(seen.some((s) => s.paused), 'listeners hear about the pause');
  const e = L.run(ip('8.8.8.8'), null, { live: true });
  assert.equal(e.sources.internetdb, 'unavailable', 'still rendered as unavailable (R9)');
  assert.deepEqual([...e.rateLimited], ['internetdb']);
  L.prefetch([ip('1.1.1.1'), ip('193.0.6.139')], { delayMs: 1000 });
  await clock.runAll();
  assert.equal(ff.log.filter((r) => r.url.includes('1.1.1.1')).length, 0, 'a new list stays paused');
  L.run(ip('1.1.1.1'), null, { live: true });
  await clock.runAll();
  assert.equal(ff.log.filter((r) => r.url.includes('1.1.1.1')).length, 5, 'a click still looks up');

  const b = setup([['https://ipinfo.io/8.8.8.8/json', { status: 429, body: {} }]]);
  b.L.prefetch([ip('8.8.8.8'), ip('1.1.1.1')], { delayMs: 1000 });
  await b.clock.runAll();
  assert.equal(b.L.prefetchStatus().paused, false);
  assert.equal(b.ff.log.filter((r) => r.url.includes('1.1.1.1')).length, 5, 'ipinfo 429 is an expected keyless limit');
});

test('delay clamping: below 1000 -> 1000, not a finite number -> 5000', async () => {
  const { L, NXI } = setup([], ['app.js']);
  for (const [v, want] of [[0, 1000], [500, 1000], [-5, 1000], [1000, 1000], [7000, 7000], [NaN, 5000], [Infinity, 5000], ['5000', 5000], [undefined, 5000], [null, 5000]]) {
    assert.equal(L.clampDelay(v), want, `lookup ${v}`);
    assert.equal(NXI.app.autoDelay(v), want, `app ${v}`);
  }
  // A 0 ms setting still waits 1000 ms between IOCs.
  const { L: L2, clock, ff } = setup();
  L2.prefetch([ip('8.8.8.8'), ip('1.1.1.1')], { delayMs: 0 });
  await clock.runAll();
  const s = spans(ff.log, ['8.8.8.8', '1.1.1.1']);
  assert.ok(s[1].first - (s[0].last + LAT) >= 1000);
});

// ---------------------------------------------------------------- app.js settings, notice, targets, control
test('settings: AUTO_RESEARCH_DEFAULT is true and AUTO_RESEARCH_DELAY_MS is 5000 at the top of app.js', () => {
  const { NXI } = setup([], ['app.js']);
  assert.equal(NXI.app.AUTO_RESEARCH_DEFAULT, true);
  assert.equal(NXI.app.AUTO_RESEARCH_DELAY_MS, 5000);
  assert.equal(NXI.app.KEYS.auto, 'nxi.auto');
  const src = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const head = src.slice(0, src.indexOf('(function (root)'));
  assert.match(head, /^const AUTO_RESEARCH_DEFAULT = true;$/m);
  assert.match(head, /^const AUTO_RESEARCH_DELAY_MS = 5000;$/m);
});

test('noticeText: Live off, Auto off (1.0.0 text) and Auto on with the real delay', () => {
  const { NXI } = setup([], ['app.js']);
  const n = NXI.app.noticeText;
  assert.equal(n(false, true, 5000), 'Live lookups are off: nothing leaves this page.');
  assert.equal(n(false, false, 5000), 'Live lookups are off: nothing leaves this page.');
  assert.equal(n(true, false, 5000), 'Clicking an IOC queries Google DNS, Shodan InternetDB, RIPEstat, RDAP registries, ipinfo and CIRCL. Pasted text never leaves this page.');
  assert.equal(n(true, true, 5000), 'Pasting starts background lookups of IPs, CIDRs and domains (one every 5 s) at Google DNS, Shodan InternetDB, RIPEstat, RDAP registries and ipinfo; clicking a hash also queries CIRCL. Pasted text never leaves this page; only the IOCs do.');
  assert.match(n(true, true, 1500), /one every 1\.5 s/);
  assert.match(n(true, true, 200), /one every 1 s/, 'clamped value shown');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes(`<p class="notice" id="notice">${n(true, true, 5000)}</p>`), 'index.html default = Auto on, 5 s');
});

test('index.html: Auto-research toggle right after Live lookups, checked, with a described progress cue', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const toggles = html.slice(html.indexOf('<div class="toggles"'), html.indexOf('</div>', html.indexOf('<div class="toggles"')));
  const ids = [...toggles.matchAll(/id="([\w-]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids, ['toggle-live', 'toggle-auto', 'auto-progress', 'toggle-sound', 'toggle-theme']);
  assert.match(toggles, /<button type="button" class="toggle check" id="toggle-auto" aria-pressed="true" aria-describedby="auto-progress"[^>]*>Auto-research<\/button>/);
  assert.match(toggles, /<span class="auto-progress" id="auto-progress" hidden><\/span>/);
  assert.ok(!/aria-live/.test(toggles), 'the cue is not a live region');
});

test('autoTargets: extracted IPs, CIDRs, domains in list order, then added rows; no hashes', () => {
  const { NXI } = setup([], ['app.js']);
  const added = NXI.app.createAdded();
  added.add(['9.9.9.9', 'added.example.org', '8.8.4.0/24'], { from: '8.8.8.8', field: 'A records' });
  const r = added.merge(NXI.extract.extract(`8.8.8.8 example.com ${SHA256} 1.1.1.0/24 2001:4860:4860::8888`));
  assert.deepEqual([...NXI.app.autoTargets(r).map((i) => i.value)],
    ['8.8.8.8', '2001:4860:4860::8888', '1.1.1.0/24', 'example.com', '9.9.9.9', '8.8.4.0/24', 'added.example.org']);
  assert.equal(NXI.app.autoTargets(undefined).length, 0);
});

test('progressText: idle, running count, paused note', () => {
  const { NXI } = setup([], ['app.js']);
  const p = NXI.app.progressText;
  assert.equal(p({ active: false, done: 4, total: 4, paused: false }), '');
  assert.equal(p({ active: true, done: 3, total: 14, paused: false }), '3/14');
  assert.equal(p({ active: true, done: 0, total: 0, paused: false }), '');
  assert.equal(p({ active: false, done: 1, total: 3, paused: true, reason: 'rate-limit' }), 'paused: Shodan rate limit');
});

// Minimal stand-ins for the three DOM nodes bindAutoResearch uses.
function fakeButton() {
  const attrs = {};
  const handlers = [];
  return {
    attrs, title: '', textContent: 'Auto-research',
    setAttribute(k, v) { attrs[k] = String(v); }, getAttribute(k) { return k in attrs ? attrs[k] : null; },
    removeAttribute(k) { delete attrs[k]; },
    addEventListener(type, fn) { if (type === 'click') handlers.push(fn); },
    click() {
      let stopped = false;
      const e = { stopImmediatePropagation() { stopped = true; } };
      for (const fn of handlers) { fn(e); if (stopped) break; }
    },
  };
}
function fakeStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), map: m };
}

test('bindBooleanPref with AUTO_RESEARCH_DEFAULT: default when unsaved, saved nxi.auto wins, click writes it', () => {
  for (const [saved, want] of [[undefined, true], ['false', false], ['true', true]]) {
    const storage = fakeStorage(saved === undefined ? {} : { 'nxi.auto': saved });
    const { NXI } = setup([], ['app.js'], { localStorage: storage });
    const b = fakeButton();
    const st = NXI.app.bindBooleanPref(b, 'nxi.auto', NXI.app.AUTO_RESEARCH_DEFAULT);
    assert.equal(st.on, want, `saved ${saved}`);
    assert.equal(b.attrs['aria-pressed'], String(want));
    b.click();
    assert.equal(storage.map.get('nxi.auto'), String(!want));
  }
  const { NXI } = setup([], ['app.js'], { localStorage: fakeStorage() });
  assert.equal(NXI.app.bindBooleanPref(fakeButton(), 'nxi.auto', false).on, false, 'an edited default of false is honoured');
});

test('header control: Live off sends nothing whatever Auto-research says; toggles cancel and restart; cue and notice follow', async () => {
  const storage = fakeStorage();
  const { NXI, L, clock, ff } = setup([], ['app.js'], { localStorage: storage });
  const said = [];
  const button = fakeButton();
  const cue = { textContent: '', hidden: true };
  const notice = { textContent: '' };
  const list = { result: NXI.extract.extract(`8.8.8.8 1.1.1.1 ${SHA256}`) };
  NXI.prefs = { live: { on: false } };
  const auto = NXI.app.bindAutoResearch(button, cue, notice, list, (m) => said.push(m));
  assert.equal(auto.on, true);
  assert.equal(button.attrs['aria-disabled'], 'true');
  assert.match(button.title, /unavailable while Live lookups is off/);
  assert.equal(notice.textContent, 'Live lookups are off: nothing leaves this page.');
  button.click(); // disabled: no state change
  assert.equal(auto.on, true);
  assert.equal(storage.map.has('nxi.auto'), false);
  await clock.runAll();
  assert.equal(ff.log.length, 0, 'Live off: no request');

  NXI.prefs.live.on = true;
  auto.sync(); // what the Live lookups click handler does
  assert.equal(button.attrs['aria-disabled'], undefined);
  assert.match(button.title, /one every 5 s/);
  assert.match(notice.textContent, /^Pasting starts background lookups/);
  assert.equal(cue.textContent, '0/2');
  assert.equal(cue.hidden, false);
  at(clock, 1100, () => button.click()); // Auto-research off mid-run
  await clock.runAll();
  assert.equal(auto.on, false);
  assert.equal(storage.map.get('nxi.auto'), 'false');
  assert.equal(notice.textContent, NXI.app.noticeText(true, false, 5000));
  assert.equal(cue.hidden, true);
  assert.deepEqual(spans(ff.log, ['8.8.8.8', '1.1.1.1']).map((x) => [x.k, x.n]), [['8.8.8.8', 5]], 'in-flight IOC finished, nothing new');
  assert.ok(!ff.log.some((r) => r.url.includes('hashlookup')));

  button.click(); // back on: restarts from the current list
  await clock.runAll();
  assert.equal(ff.log.filter((r) => r.url.includes('1.1.1.1')).length, 5);
  assert.equal(cue.hidden, true, 'all done: cue hidden');
  assert.equal(L.prefetchStatus().done, 2);
});

test('header control: the pause is announced once and shown in the cue', async () => {
  const { NXI, clock } = setup([['https://internetdb.shodan.io/8.8.8.8', { status: 429, body: fx('internetdb-429') }]], ['app.js'], { localStorage: fakeStorage() });
  const said = [];
  const cue = { textContent: '', hidden: true };
  NXI.prefs = { live: { on: true } };
  const list = { result: NXI.extract.extract('8.8.8.8 1.1.1.1') };
  const auto = NXI.app.bindAutoResearch(fakeButton(), cue, { textContent: '' }, list, (m) => said.push(m));
  await clock.runAll();
  auto.sync();
  assert.equal(cue.textContent, 'paused: Shodan rate limit');
  assert.equal(said.filter((m) => /paused: Shodan rate limit/.test(m)).length, 1);
});

test('check.mjs: the storage-key gate allows exactly nxi.theme, nxi.sound, nxi.live and nxi.auto', () => {
  const out = execFileSync(process.execPath, [new URL('../scripts/check.mjs', import.meta.url).pathname], { encoding: 'utf8' });
  assert.match(out, /^ok\s+localStorage keys limited to nxi\.theme, nxi\.sound, nxi\.live, nxi\.auto$/m);
});
