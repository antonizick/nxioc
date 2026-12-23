// NXI qa_browser.mjs: Phase 07 browser QA over file:// in headless Chromium or Brave, driven over the DevTools protocol.
// Dev-time only (the matrix scenario makes live lookups); zero dependencies; prints JSON. Not run in CI.
//
// Usage: node scripts/qa_browser.mjs <chromium|brave|/path/to/binary> <scenario> [options]
//   matrix  [--iocs a,b,c]   sample pasted; per IOC: click, Network requests (URL, status, CORS, time, rendered),
//                            sequential check, reopen from cache (0 requests), launch-link hrefs
//   links   --iocs a,b       open each IOC's launch links in a new tab; final URL and title after 10 s
//   static                   no request on load, paste, toggles, selection, Copy all; CSP blocks inline script,
//                            inline handlers and remote scripts (scratch copy of index.html)
//   perf    [--wrap off]     2 MiB paste: time to list rendered, long tasks (frames forced by the canvas)
//   hostile                  stubbed fetch returns hostile JSON; the card must render inert, clipped text
//   a11y                     reduced-motion and 200 % zoom emulation checks
//   cidr    [--shots dir]    Phase 07a: Add on the 8.8.8.8 card's CIDR row (list group, marker, card stays open,
//                            "Added", 0 requests from adding); broad cue; screenshots of the card and both themes
//   auto    [--delay ms] [--iocs a,b] [--shots dir]
//                           Phase 08a auto-research (ADR-0024) on a scratch copy with AUTO_RESEARCH_DELAY_MS = --delay
//                           (default 1500): (a) paste -> background spans never overlap, >= delay apart, settle time,
//                           no CIRCL, reserved 0 requests; (b) researched IOC opens with 0 requests; (c) a click on an
//                           unreached IOC is served next; (d) Auto off -> 0 requests on paste; (e) reload keeps the
//                           choice; (f) Live off mid-run aborts the request in flight and sends nothing more.
//                           --iocs replaces the pasted text with just these values (the real-delay run).
// Every other scenario runs with Auto-research off (nxi.auto=false preset), so it measures click-only behaviour as in 1.0.0.
// matrix: --iocs values not in the sample are appended to the pasted text, so any IOC (e.g. a CIDR) can be clicked.
// Every scenario takes --root <dir> to test another copy of the app (default: this checkout).
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, writeFile, rm, cp, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
let APP = ROOT; // the checkout under test (--root): index.html and samples/ are read from here
const BINARIES = { chromium: '/usr/bin/chromium', brave: '/usr/bin/brave' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- browser + CDP session
async function launch(bin) {
  const profile = await mkdtemp(join(tmpdir(), 'nxi-qa-'));
  const proc = spawn(bin, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run',
    '--no-default-browser-check', '--window-size=1400,900', '--disable-gpu', 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'ignore'] });
  const portFile = join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !existsSync(portFile); i++) await sleep(100);
  const port = (await readFile(portFile, 'utf8')).split('\n')[0];
  const version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const page = targets.find((t) => t.type === 'page');
  const cdp = await connect(page.webSocketDebuggerUrl);
  return {
    cdp, port, version,
    async close() { cdp.close(); proc.kill(); await sleep(300); await rm(profile, { recursive: true, force: true }); },
  };
}

function connect(url) {
  return new Promise((ok, fail) => {
    const ws = new WebSocket(url);
    let id = 0;
    const pending = new Map();
    const handlers = new Map();
    ws.onmessage = (m) => {
      const msg = JSON.parse(m.data);
      if (msg.id && pending.has(msg.id)) {
        const p = pending.get(msg.id); pending.delete(msg.id);
        msg.error ? p.fail(new Error(msg.error.message)) : p.ok(msg.result);
      } else if (msg.method) (handlers.get(msg.method) || []).forEach((fn) => fn(msg.params));
    };
    ws.onerror = fail;
    ws.onopen = () => ok({
      send(method, params = {}) { return new Promise((o, f) => { pending.set(++id, { ok: o, fail: f }); ws.send(JSON.stringify({ id, method, params })); }); },
      on(method, fn) { if (!handlers.has(method)) handlers.set(method, []); handlers.get(method).push(fn); },
      close() { ws.close(); },
    });
  });
}

async function evaluate(cdp, expression) {
  const r = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}

// Every network request the page makes (file:// loads excluded), with redirects, status, ACAO and failures.
function recordNetwork(cdp) {
  const reqs = new Map();
  const order = [];
  cdp.on('Network.requestWillBeSent', (p) => {
    if (p.request.url.startsWith('file:') || p.request.url.startsWith('data:')) return;
    let r = reqs.get(p.requestId);
    if (!r) { r = { id: p.requestId, url: p.request.url, start: p.timestamp, wall: p.wallTime, hops: [] }; reqs.set(p.requestId, r); order.push(r); }
    if (p.redirectResponse) r.hops.push({ url: r.hops.length ? r.hops[r.hops.length - 1].to : r.url, status: p.redirectResponse.status, to: p.request.url });
    r.finalUrl = p.request.url;
  });
  cdp.on('Network.responseReceived', (p) => {
    const r = reqs.get(p.requestId); if (!r) return;
    const h = Object.fromEntries(Object.entries(p.response.headers).map(([k, v]) => [k.toLowerCase(), v]));
    r.status = p.response.status; r.acao = h['access-control-allow-origin'] ?? null; r.contentType = h['content-type'] ?? null;
  });
  cdp.on('Network.loadingFinished', (p) => { const r = reqs.get(p.requestId); if (r) { r.end = p.timestamp; r.bytes = p.encodedDataLength; } });
  cdp.on('Network.loadingFailed', (p) => {
    const r = reqs.get(p.requestId); if (!r) return;
    r.end = p.timestamp; r.failed = p.errorText; r.cors = p.corsErrorStatus?.corsError ?? null; r.blocked = p.blockedReason ?? null;
  });
  return { all: () => order.slice(), since: (n) => order.slice(n), get count() { return order.length; } };
}

function consoleLog(cdp) {
  const out = [];
  cdp.on('Runtime.consoleAPICalled', (p) => out.push({ kind: 'console.' + p.type, text: p.args.map((a) => a.value ?? a.description).join(' ') }));
  cdp.on('Runtime.exceptionThrown', (p) => out.push({ kind: 'exception', text: p.exceptionDetails.exception?.description || p.exceptionDetails.text }));
  cdp.on('Log.entryAdded', (p) => out.push({ kind: 'log.' + p.entry.source + '.' + p.entry.level, text: p.entry.text, url: p.entry.url }));
  return out;
}

async function openApp(cdp, file = join(APP, 'index.html')) {
  await cdp.send('Page.enable');
  await cdp.send('Network.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Log.enable');
  const loaded = new Promise((r) => cdp.on('Page.loadEventFired', r));
  await cdp.send('Page.navigate', { url: pathToFileURL(file).href });
  await loaded;
  await sleep(500);
}

async function paste(cdp, text) {
  await evaluate(cdp, `(() => { const m = document.getElementById('memo'); m.focus(); m.value = ${JSON.stringify(text)};
    m.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await sleep(600);
}

// A real mouse click (trusted event, user gesture) on the row of `value`; returns false if the row is not listed.
async function clickRow(cdp, value) {
  const pt = await evaluate(cdp, `(() => { const r = NXI.iocList.rowFor(${JSON.stringify(value)}); if (!r) return null;
    r.scrollIntoView({ block: 'center' }); const b = r.querySelector('.ioc-value').getBoundingClientRect();
    return { x: b.left + Math.min(40, b.width / 2), y: b.top + b.height / 2 }; })()`);
  if (!pt) return false;
  await sleep(200);
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
    await cdp.send('Input.dispatchMouseEvent', { type, x: pt.x, y: pt.y, button: 'left', clickCount: type === 'mouseMoved' ? 0 : 1 });
  }
  return true;
}

async function key(cdp, k) {
  const codes = { Escape: 27, Enter: 13, Tab: 9, ' ': 32 };
  for (const type of ['keyDown', 'keyUp']) await cdp.send('Input.dispatchKeyEvent', { type, key: k, code: k === ' ' ? 'Space' : k, windowsVirtualKeyCode: codes[k] });
}

async function waitIdle(cdp, timeoutMs = 45000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const s = await evaluate(cdp, `(() => { const s = NXI.lookup._stats(); const c = document.querySelector('#card-root .card');
      return { idle: s.queued === 0 && s.inFlight === 0, loading: c ? c.querySelectorAll('[data-state="loading"], .skeleton').length : 0 }; })()`);
    if (s.idle && s.loading === 0) return Date.now() - t0;
    await sleep(250);
  }
  return null;
}

// Which source a URL belongs to (spec §2.1 templates).
function sourceOf(url) {
  if (/rdap\.org\/ip\//.test(url)) return 'rdap-ip';
  if (/rdap\.org\/domain\//.test(url)) return 'rdap-domain';
  if (/prefix-overview/.test(url)) return 'ripe-prefix';
  if (/stat\.ripe\.net\/data\/rir/.test(url)) return 'ripe-rir';
  if (/internetdb\.shodan\.io/.test(url)) return 'internetdb';
  if (/ipinfo\.io/.test(url)) return 'ipinfo';
  if (/abuseipdb\.com/.test(url)) return 'abuseipdb';
  if (/dns\.google.*type=A$/.test(url)) return 'dns-a';
  if (/dns\.google.*type=MX/.test(url)) return 'dns-mx';
  if (/dns\.google.*type=NS/.test(url)) return 'dns-ns';
  if (/hashlookup\.circl\.lu/.test(url)) return 'hashlookup';
  return 'other';
}

// ---------------------------------------------------------------- scenarios
const DEFAULT_IOCS = ['8.8.8.8', '10.20.30.40', '2001:4860:4860::8888', 'example.com',
  'd41d8cd98f00b204e9800998ecf8427e', 'da39a3ee5e6b4b0d3255bfef95601890afd80709',
  'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', '171.25.193.25'];

async function matrix(b, opts) {
  const { cdp } = b;
  const net = recordNetwork(cdp);
  const logs = consoleLog(cdp);
  await openApp(cdp);
  const onLoad = net.count;
  const extra = opts.iocs ? '\n\nQA extra IOCs: ' + opts.iocs.join(' ') + '\n' : '';
  await paste(cdp, (await readFile(join(APP, 'samples/NXI_mixed-sample.txt'), 'utf8')) + extra);
  const list = await evaluate(cdp, `({ rows: document.querySelectorAll('#iocs li.ioc').length, count: document.getElementById('iocs').dataset.count })`);
  const afterPaste = net.count;
  const results = [];
  for (const value of opts.iocs || DEFAULT_IOCS) {
    const mark = net.count;
    const clickedAt = Date.now();
    if (!(await clickRow(cdp, value))) { results.push({ value, error: 'row not listed' }); continue; }
    const waited = await waitIdle(cdp);
    await sleep(300);
    const card = await evaluate(cdp, `(() => {
      const c = document.querySelector('#card-root .card'); if (!c) return null;
      const ioc = NXI.card.current(); let entry = null; const fn = (e) => { entry = e; };
      NXI.lookup.run(ioc, fn, { live: true }); NXI.lookup.unsubscribe(ioc.value, fn);
      const flat = (e) => e ? Object.assign({}, e.sources, e.sections && e.sections.resolved && e.sections.resolved.sources ? Object.fromEntries(Object.entries(e.sections.resolved.sources).map(([k, v]) => ['resolved:' + k, v])) : {}) : {};
      return {
        title: c.querySelector('.card-value').textContent,
        indicators: c.querySelector('.indicators').dataset.level + ' / ' + c.querySelector('.indicators-reasons').textContent,
        note: c.querySelector('.card-main-note').hidden ? null : c.querySelector('.card-main-note').textContent,
        sections: [...c.querySelectorAll('.card-section')].map((s) => ({ key: s.dataset.section, state: s.dataset.state,
          rows: [...s.querySelectorAll(':scope > dl > dt')].map((dt) => dt.textContent + ': ' + dt.nextElementSibling.textContent.slice(0, 80)) })),
        sources: flat(entry),
        links: [...c.querySelectorAll('a.launch')].map((a) => ({ text: a.textContent, href: a.href, target: a.target, rel: a.rel })),
      };
    })()`);
    const reqs = net.since(mark).map((r) => ({
      source: sourceOf(r.url), url: r.url, hops: r.hops, status: r.status ?? null, acao: r.acao ?? null,
      failed: r.failed ?? null, cors: r.cors ?? null, blocked: r.blocked ?? null,
      ms: r.end ? Math.round((r.end - r.start) * 1000) : null, start: r.start, end: r.end,
    }));
    let overlaps = 0;
    for (let i = 1; i < reqs.length; i++) if (reqs[i - 1].end && reqs[i].start < reqs[i - 1].end - 0.001) overlaps++;
    // Reopen: Esc, click again; a cached entry makes zero requests.
    await key(cdp, 'Escape');
    await sleep(300);
    const mark2 = net.count;
    await clickRow(cdp, value);
    await sleep(1500);
    const reopen = net.count - mark2;
    const reopenTitle = await evaluate(cdp, `(document.querySelector('#card-root .card .card-value') || {}).textContent || null`);
    await key(cdp, 'Escape');
    await sleep(300);
    results.push({
      value, waitedMs: waited, totalMs: Date.now() - clickedAt, card,
      requests: reqs.map(({ start, end, ...r }) => r), overlaps, reopenRequests: reopen, reopenTitle,
    });
  }
  return {
    requestsOnLoad: onLoad, requestsDuringPaste: afterPaste - onLoad, list, results,
    stats: await evaluate(cdp, 'NXI.lookup._stats()'),
    console: logs.filter((l) => !/favicon/.test(l.url || '')),
  };
}

async function links(b, opts) {
  const { cdp } = b;
  await openApp(cdp);
  const out = [];
  for (const value of opts.iocs) {
    const ioc = await evaluate(cdp, `NXI.extract.classify(${JSON.stringify(value)})`);
    const hrefs = await evaluate(cdp, `(() => { const i = NXI.extract.classify(${JSON.stringify(value)}); return [NXI.links.vt(i), NXI.links.ipinfo(i), NXI.links.abuseipdb(i)].filter(Boolean); })()`);
    for (const href of hrefs) {
      const t = await cdp.send('Target.createTarget', { url: href });
      await sleep(10000);
      const targets = await (await fetch(`http://127.0.0.1:${b.port}/json/list`)).json();
      const tab = targets.find((x) => x.id === t.targetId);
      out.push({ value, type: ioc && ioc.type, href, finalUrl: tab && tab.url, title: tab && tab.title });
      await cdp.send('Target.closeTarget', { targetId: t.targetId });
    }
  }
  return out;
}

async function staticChecks(b) {
  const { cdp } = b;
  const net = recordNetwork(cdp);
  const logs = consoleLog(cdp);
  await openApp(cdp);
  await sleep(1500);
  const steps = { load: net.count };
  await paste(cdp, await readFile(join(APP, 'samples/NXI_mixed-sample.txt'), 'utf8'));
  steps.paste = net.count;
  await evaluate(cdp, `(async () => {
    for (const id of ['btn-defanged', 'btn-raw', 'toggle-theme', 'toggle-theme', 'btn-copy', 'toggle-sound', 'toggle-sound']) document.getElementById(id).click();
    const boxes = document.querySelectorAll('#iocs .ioc-select'); boxes[0].click(); boxes[3].click();
    document.getElementById('preamble').dispatchEvent(new PointerEvent('pointerenter', { bubbles: true }));
    document.getElementById('preamble').click();
    await new Promise((r) => setTimeout(r, 1500));
  })()`);
  steps.interactions = net.count;
  const storage = await evaluate(cdp, `Object.keys(localStorage).map((k) => k + '=' + localStorage.getItem(k))`);

  // CSP: a scratch copy of the app with an inline script, an inline handler and a remote script must block all three.
  const dir = await mkdtemp(join(tmpdir(), 'nxi-csp-'));
  await cp(join(APP, 'src'), join(dir, 'src'), { recursive: true });
  const html = (await readFile(join(APP, 'index.html'), 'utf8')).replace('</body>',
    '<script>window.__inline = 1;</script><img src="nope.png" onerror="window.__handler = 1">' +
    '<script src="https://example.com/x.js"></script><div id="h"></div></body>');
  await writeFile(join(dir, 'index.html'), html);
  const b2 = await launch(b.bin);
  const net2 = recordNetwork(b2.cdp);
  const logs2 = consoleLog(b2.cdp);
  await b2.cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__violations = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__violations.push(e.violatedDirective + ' ' + (e.blockedURI || 'inline')));` });
  await openApp(b2.cdp, join(dir, 'index.html'));
  await sleep(800);
  const csp = await evaluate(b2.cdp, `({ inline: window.__inline === 1, handler: window.__handler === 1, appLoaded: !!(window.NXI && NXI.app),
    violations: window.__violations })`);
  csp.remoteRequests = net2.all().map((r) => ({ url: r.url, blocked: r.blocked, failed: r.failed }));
  csp.console = logs2.map((l) => l.kind + ': ' + l.text.slice(0, 160));
  await b2.close();
  await rm(dir, { recursive: true, force: true });
  return { requests: steps, requestList: net.all().map((r) => r.url), storage, console: logs, csp };
}

function twoMiB() {
  const SHA256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
  const words = 'the attacker used readme.md version 1.2.3.4.5 at 12:30:45 then beaconed to'.split(' ');
  const parts = []; let len = 0; let k = 0;
  while (len < 2 * 1024 * 1024) {
    k++;
    const w = k % 25 === 0 ? `203.0.113.${k % 256}` : k % 40 === 0 ? `host${k % 3000}[.]example[.]com` : k % 200 === 0 ? SHA256 : words[k % words.length];
    parts.push(w); len += w.length + 1;
  }
  return parts.join(' ');
}

async function perf(b, opts) {
  const { cdp } = b;
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__long = [];
    new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push(Math.round(e.duration)))).observe({ type: 'longtask', buffered: true });` });
  await openApp(cdp);
  if (opts.wrap) await evaluate(cdp, `document.getElementById('memo').setAttribute('wrap', ${JSON.stringify(opts.wrap)})`);
  const text = twoMiB();
  await evaluate(cdp, `window.__text = ${JSON.stringify(text)}; true`);
  const runs = [];
  for (let i = 0; i < 3; i++) {
    await evaluate(cdp, `(() => { const m = document.getElementById('memo'); m.value = ''; m.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await sleep(800);
    const r = await evaluate(cdp, `new Promise((done) => {
      window.__long = []; const pane = document.getElementById('iocs'); const m = document.getElementById('memo');
      const t0 = performance.now(); m.value = window.__text; m.dispatchEvent(new Event('input', { bubbles: true }));
      const obs = new MutationObserver(() => { if (pane.dataset.count !== '0') { obs.disconnect();
        const tList = performance.now() - t0;
        requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => done({ listMs: Math.round(tList),
          paintedMs: Math.round(performance.now() - t0), count: pane.dataset.count, rows: pane.querySelectorAll('li.ioc').length,
          longTasks: window.__long.slice() }), 200))); } });
      obs.observe(pane, { attributes: true, attributeFilter: ['data-count'] });
    })`);
    runs.push(r);
  }
  const inPage = await evaluate(cdp, `(() => { const t = []; for (let i = 0; i < 5; i++) { const a = performance.now(); NXI.extract.extract(window.__text); t.push(Math.round(performance.now() - a)); } return t; })()`);
  return { wrap: opts.wrap || '(default soft)', bytes: text.length, runs, extractInPageMs: inPage, debounceMs: 150 };
}

// Hostile API responses through a stubbed fetch (no network): HTML in RDAP vcards, very long strings, 10,000 ports.
async function hostile(b) {
  const { cdp } = b;
  const logs = consoleLog(cdp);
  const long = 'A'.repeat(5000);
  const html = '<img src=x onerror="window.__pwned=1"><script>window.__pwned=2</script>';
  const routes = {
    'rdap.org/ip': { objectClassName: 'ip network', handle: html, name: long, startAddress: '8.8.8.0', endAddress: '8.8.8.255', type: html, country: 'US',
      entities: [{ roles: ['registrant'], vcardArray: ['vcard', [['fn', {}, 'text', html + long], ['kind', {}, 'text', 'org']]] }] },
    'prefix-overview': { data: { resource: '8.8.8.0/24', asns: [{ asn: 15169, holder: html }] } },
    'data/rir': { data: { rirs: [{ rir: html, status: long, country: 'US' }] } },
    internetdb: { ip: '8.8.8.8', ports: Array.from({ length: 10000 }, (_, i) => i + 1), hostnames: [html, long + '.example.com', 'dns.google'],
      cpes: Array.from({ length: 300 }, (_, i) => 'cpe:/a:' + html + i), tags: Array.from({ length: 50 }, (_, i) => 'tag' + i + html), vulns: ['CVE-0000-0000'] },
    'ipinfo.io': { city: html, region: long, country: 'US', org: 'AS15169 ' + html },
  };
  // Response bodies as JSON text; the RDAP one carries a "__proto__" key (prototype-pollution probe).
  const bodies = Object.fromEntries(Object.entries(routes).map(([k, v]) => [k, JSON.stringify(v)]));
  bodies['rdap.org/ip'] = bodies['rdap.org/ip'].replace(/^\{/, '{"__proto__":{"polluted":"yes"},"constructor":{"prototype":{"polluted":"yes"}},');
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__routes = ${JSON.stringify(bodies)};
    window.fetch = (url) => { const k = Object.keys(window.__routes).find((x) => String(url).includes(x));
      return Promise.resolve(new Response(k ? window.__routes[k] : '{}', { status: k ? 200 : 404, headers: { 'content-type': 'application/json' } })); };` });
  await openApp(cdp);
  await paste(cdp, 'Hostile: 8.8.8.8 and <img src=x onerror="window.__pwned=3">evil.example.net<script>window.__pwned=4</script> ' + html);
  const t0 = Date.now();
  await clickRow(cdp, '8.8.8.8');
  await waitIdle(cdp, 20000);
  const renderMs = Date.now() - t0;
  const r = await evaluate(cdp, `(() => { const c = document.querySelector('#card-root .card');
    const texts = [...c.querySelectorAll('dd')].map((d) => d.textContent.length);
    return { pwned: window.__pwned || null, polluted: ({}).polluted || null, imgs: document.querySelectorAll('img').length,
      scripts: document.querySelectorAll('script:not([src])').length, rows: [...document.querySelectorAll('#iocs li.ioc')].map((l) => l.nxiIoc.value),
      longestDd: Math.max(...texts), cardScrollHeight: c.scrollHeight, cardHeight: c.offsetHeight, cardWidth: c.offsetWidth,
      indicators: c.querySelector('.indicators-reasons').textContent,
      htmlShownAsText: c.textContent.includes('<img src=x'),
      sections: [...c.querySelectorAll('.card-section')].map((s) => s.dataset.section + ':' + s.dataset.state),
      ports: (() => { const dt = [...c.querySelectorAll('dt')].find((d) => d.textContent === 'Open ports'); return dt ? dt.nextElementSibling.textContent.slice(0, 120) + ' … [' + dt.nextElementSibling.textContent.length + ' chars]' : null; })(),
      tallest: [...c.querySelectorAll('dd, .card-section > p')].map((d) => [Math.round(d.getBoundingClientRect().height), (d.previousElementSibling || {}).textContent || d.className, d.textContent.length])
        .sort((x, y) => y[0] - x[0]).slice(0, 6),
      addButtons: [...c.querySelectorAll('.card-add')].map((x) => x.textContent + ' | ' + x.title.slice(0, 100)) }; })()`);
  return { renderMs, ...r, console: logs.filter((l) => !/favicon/.test(l.url || '')) };
}

async function a11y(b) {
  const { cdp } = b;
  await openApp(cdp);
  await paste(cdp, await readFile(join(APP, 'samples/NXI_mixed-sample.txt'), 'utf8'));
  const out = {};
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await sleep(500);
  await clickRow(cdp, '10.20.30.40');
  await sleep(400);
  out.reducedMotion = await evaluate(cdp, `(() => { const c = document.querySelector('#card-root .card'); const cs = c && getComputedStyle(c);
    const fx = document.getElementById('bg-fx'); return { cardAnimation: cs && cs.animationName, cardTransition: cs && cs.transitionDuration,
    canvasDisplay: getComputedStyle(fx).display, canvasVisibility: getComputedStyle(fx).visibility,
    rowTransition: getComputedStyle(document.querySelector('#iocs li.ioc')).transitionDuration }; })()`);
  await key(cdp, 'Escape');
  await cdp.send('Emulation.setEmulatedMedia', { features: [] });
  // 200 % zoom on a 1400 px window = a 700 px CSS viewport.
  for (const [w, h, label] of [[700, 450, 'zoom200'], [1400, 900, 'zoom100']]) {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: false });
    await sleep(500);
    out[label] = await evaluate(cdp, `(() => { const d = document.documentElement; const vis = (id) => { const r = document.getElementById(id).getBoundingClientRect(); return r.width > 0 && r.right <= d.clientWidth + 1; };
      return { horizontalScroll: d.scrollWidth > d.clientWidth, memo: vis('memo'), preamble: vis('preamble'), list: vis('iocs'), copy: vis('btn-copy'), live: vis('toggle-live'),
        gridColumns: getComputedStyle(document.querySelector('.layout')).gridTemplateColumns }; })()`);
  }
  return out;
}

// Phase 08b: the AbuseIPDB button in the card footer (IP, domain, verified and unverified CIDR, hash), both themes.
// Live lookups are switched off, so the run makes no network request at all.
async function abuse(b, opts) {
  const { cdp } = b;
  const net = recordNetwork(cdp);
  const shots = [];
  async function shot(name) {
    if (!opts.shots) return;
    await mkdir(opts.shots, { recursive: true });
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
    const file = join(opts.shots, `NXI_phase08b-${name}.jpg`);
    await writeFile(file, Buffer.from(data, 'base64'));
    shots.push(file);
  }
  await openApp(cdp);
  await evaluate(cdp, `document.getElementById('toggle-live').getAttribute('aria-pressed') === 'true' && document.getElementById('toggle-live').click()`);
  await paste(cdp, 'Block 8.8.8.8, example.com, 203.0.113.0/24, 172.64.0.0/13 and d41d8cd98f00b204e9800998ecf8427e.');
  const out = { cards: [] };
  for (const value of ['8.8.8.8', 'example.com', '203.0.113.0/24', '172.64.0.0/13', 'd41d8cd98f00b204e9800998ecf8427e']) {
    await clickRow(cdp, value);
    await sleep(500);
    out.cards.push(await evaluate(cdp, `(() => { const c = document.querySelector('#card-root .card'); return { value: ${JSON.stringify(value)},
      links: [...c.querySelectorAll('a.launch')].map((a) => a.textContent.replace('↗', '') + ' ' + a.href + ' ' + a.target + ' ' + a.rel),
      reputation: c.querySelector('.reputation p').textContent, footer: !!c.querySelector('.card-launch'),
      bg: (c.querySelector('.launch-abuseipdb') ? getComputedStyle(c.querySelector('.launch-abuseipdb')).backgroundColor : null) }; })()`));
    if (value === '8.8.8.8') await shot('card-footer-ip-light');
    if (value === '203.0.113.0/24') await shot('card-footer-cidr-light');
    await key(cdp, 'Escape');
    await sleep(300);
  }
  await evaluate(cdp, `document.getElementById('toggle-theme').click()`);
  await sleep(400);
  await clickRow(cdp, '8.8.8.8');
  await sleep(500);
  await shot('card-footer-ip-dark');
  out.requestsToAbuseipdb = net.count;
  out.shots = shots;
  return out;
}

// Phase 07a: Add on the CIDR row of the 8.8.8.8 card, the "Networks (CIDR)" group, the broad cue, screenshots.
async function cidr(b, opts) {
  const { cdp } = b;
  const net = recordNetwork(cdp);
  const logs = consoleLog(cdp);
  const shots = [];
  async function shot(name) {
    if (!opts.shots) return;
    await mkdir(opts.shots, { recursive: true });
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
    const file = join(opts.shots, `NXI_phase07a-${name}.jpg`);
    await writeFile(file, Buffer.from(data, 'base64'));
    shots.push(file);
  }
  await openApp(cdp);
  await evaluate(cdp, `document.documentElement.getAttribute('data-theme') === 'light' && document.getElementById('toggle-theme').click()`);
  await paste(cdp, 'Partner ask: block 203.0.113.0/24, the wide range 172.64.0.0/13 and the host 8.8.8.8.\n' +
    'Not CIDRs: hxxp://198.51.100.45/24 (a URL path) and the date 10/12/2024.');
  const out = {};
  out.listBefore = await evaluate(cdp, `[...document.querySelectorAll('#iocs .ioc-group')].map((g) => g.querySelector('h3').textContent + ': ' +
    [...g.querySelectorAll('li.ioc')].map((l) => l.dataset.value + (l.dataset.broad ? ' [broad]' : '') + (l.title ? ' {' + l.title + '}' : '')).join(', '))`);
  await clickRow(cdp, '8.8.8.8');
  out.waitedMs = await waitIdle(cdp);
  await sleep(400);
  const cidrRow = `[...document.querySelectorAll('#card-root .card dt')].find((d) => d.textContent === 'CIDR' && d.closest('[data-section="network"]'))`;
  out.cidrRowBefore = await evaluate(cdp, `(() => { const dt = ${cidrRow}; if (!dt) return null; const dd = dt.nextElementSibling; const btn = dd.querySelector('.card-add');
    return { text: dd.querySelector('.val').textContent, alt: [...dd.querySelectorAll('.alt')].map((a) => a.textContent), button: btn && btn.textContent, label: btn && btn.getAttribute('aria-label') }; })()`);
  await shot('card-cidr-add-before-dark');
  const mark = net.count;
  // A trusted click on the Add button.
  const pt = await evaluate(cdp, `(() => { const b = ${cidrRow}.nextElementSibling.querySelector('.card-add').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`);
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
    await cdp.send('Input.dispatchMouseEvent', { type, x: pt.x, y: pt.y, button: 'left', clickCount: type === 'mouseMoved' ? 0 : 1 });
  }
  await sleep(1200);
  out.requestsFromAdd = net.count - mark;
  out.afterAdd = await evaluate(cdp, `(() => { const dt = ${cidrRow}; const row = NXI.iocList.rowFor('8.8.8.0/24');
    return { cardOpen: NXI.card.isOpen(), cardValue: NXI.card.current() && NXI.card.current().value,
      button: dt && dt.nextElementSibling.querySelector('.card-add').textContent,
      row: row && { classes: row.className, group: row.closest('.ioc-group').querySelector('h3').textContent, chip: row.querySelector('.chip').textContent,
        marker: row.querySelector('.added-marker') && row.querySelector('.added-marker').title, title: row.title,
        valueColor: getComputedStyle(row.querySelector('.ioc-value')).color },
      added: NXI.added.values(), status: document.getElementById('status').textContent }; })()`);
  await shot('card-cidr-added-dark');
  await key(cdp, 'Escape');
  await sleep(300);
  // Tick the CIDRs and the IP; Defanged; the block message order is IP, CIDR.
  await evaluate(cdp, `(() => { for (const v of ['8.8.8.0/24', '203.0.113.0/24', '172.64.0.0/13', '8.8.8.8']) NXI.iocList.rowFor(v).nxiBox.click();
    document.getElementById('btn-defanged').click(); })()`);
  await sleep(300);
  out.blockMessage = await evaluate(cdp, `NXI.selection.message()`);
  out.copyAll = await evaluate(cdp, `NXI.extract.format(NXI.iocList.result, NXI.display.mode)`);
  out.broadMarker = await evaluate(cdp, `(() => { const m = document.querySelector('#iocs li[data-broad] .broad-marker'); if (!m) return null; const cs = getComputedStyle(m);
    return { text: m.textContent, title: m.title, color: cs.color, border: cs.borderTopStyle + ' ' + cs.borderTopColor }; })()`);
  await shot('list-cidr-group-dark');
  await evaluate(cdp, `document.getElementById('toggle-theme').click()`);
  await sleep(400);
  await shot('list-cidr-group-light');
  // The CIDR card itself (light theme, defanged), opened from the added row.
  await clickRow(cdp, '8.8.8.0/24');
  out.cidrCardWaitedMs = await waitIdle(cdp);
  await sleep(400);
  out.cidrCard = await evaluate(cdp, `(() => { const c = document.querySelector('#card-root .card');
    return { title: c.querySelector('.card-value').textContent, chip: c.querySelector('.chip').textContent,
      indicators: c.querySelector('.indicators').dataset.level + ' / ' + c.querySelector('.indicators-reasons').textContent,
      sections: [...c.querySelectorAll('.card-section')].map((s) => s.dataset.section + ': ' + [...s.querySelectorAll(':scope > dl > dt')].map((d) => d.textContent).join(', ')),
      reputation: c.querySelector('.reputation p').textContent, links: [...c.querySelectorAll('a.launch')].map((a) => a.href), footer: !!c.querySelector('.card-launch') }; })()`);
  await shot('card-cidr-light-defanged');
  await key(cdp, 'Escape');
  await sleep(300);
  // A range with no verified launch page (ipinfo has pages only for IPv4 /8, /16, /24): no footer, no empty gap.
  await clickRow(cdp, '172.64.0.0/13');
  out.wideCardWaitedMs = await waitIdle(cdp);
  await sleep(400);
  out.wideCard = await evaluate(cdp, `(() => { const c = document.querySelector('#card-root .card'); const last = c.lastElementChild;
    return { title: c.querySelector('.card-value').textContent, footer: !!c.querySelector('.card-launch'), links: c.querySelectorAll('a.launch').length,
      lastBlock: last.className, cidrRow: ([...c.querySelectorAll('dt')].find((d) => d.textContent === 'CIDR') || {}).nextElementSibling?.textContent || null,
      gapBelowLast: Math.round(c.getBoundingClientRect().bottom - last.getBoundingClientRect().bottom) }; })()`);
  await shot('card-cidr-no-launch-light');
  await key(cdp, 'Escape');
  out.requests = net.all().map((r) => ({ source: sourceOf(r.url), url: r.url, status: r.status ?? null, acao: r.acao ?? null, failed: r.failed ?? null }));
  out.console = logs;
  out.shots = shots;
  return out;
}

// ---------------------------------------------------------------- Phase 08a: auto-research
async function auto(b, opts) {
  const delay = opts.delay ? Number(opts.delay) : 1500;
  const dir = await mkdtemp(join(tmpdir(), 'nxi-auto-'));
  await cp(join(APP, 'src'), join(dir, 'src'), { recursive: true });
  await cp(join(APP, 'index.html'), join(dir, 'index.html'));
  const appJs = join(dir, 'src/app.js');
  const code = await readFile(appJs, 'utf8');
  if (!/^const AUTO_RESEARCH_DELAY_MS = 5000;$/m.test(code)) throw new Error('AUTO_RESEARCH_DELAY_MS line not found');
  await writeFile(appJs, code.replace(/^const AUTO_RESEARCH_DELAY_MS = 5000;$/m, `const AUTO_RESEARCH_DELAY_MS = ${delay};`));
  const file = join(dir, 'index.html');
  const text = opts.iocs ? opts.iocs.join('\n') : await readFile(join(APP, 'samples/NXI_mixed-sample.txt'), 'utf8');
  const { cdp } = b;
  const net = recordNetwork(cdp);
  const logs = consoleLog(cdp);
  const out = { delayMs: delay };
  const shots = [];
  async function shot(name) {
    if (!opts.shots) return;
    await mkdir(opts.shots, { recursive: true });
    const r = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
    const theme = await evaluate(cdp, `document.documentElement.getAttribute('data-theme')`);
    const path = join(opts.shots, `NXI_phase08a-${name}-${theme}.jpg`);
    await writeFile(path, Buffer.from(r.data, 'base64'));
    shots.push(path);
  }
  const header = () => evaluate(cdp, `(() => { const t = document.getElementById('toggle-auto'); const c = document.getElementById('auto-progress');
    return { pressed: t.getAttribute('aria-pressed'), disabled: t.getAttribute('aria-disabled'), title: t.title, glyph: getComputedStyle(t, '::before').content,
      cue: c.hidden ? null : c.textContent, notice: document.getElementById('notice').textContent, stored: localStorage.getItem('nxi.auto') }; })()`);
  const status = () => evaluate(cdp, `({ ...NXI.lookup.prefetchStatus(), stats: NXI.lookup._stats() })`);

  await openApp(cdp, file);
  out.fresh = await header();
  await shot('control-on-idle');
  // (a) paste: the background run
  const pastedAt = await evaluate(cdp, `Date.now()`);
  await paste(cdp, text);
  const cues = new Set();
  let clicked = null;
  const t0 = Date.now();
  for (;;) {
    const st = await status();
    const h = await header();
    if (h.cue) cues.add(h.cue);
    if (st.done === 1 && !clicked && st.active && !opts.iocs) {
      // (c) click the last eligible IOC that has not been reached yet
      const target = await evaluate(cdp, `(() => { const vals = [...document.querySelectorAll('#iocs li.ioc')].filter((l) => !l.dataset.reserved && /^(ipv4|ipv6|cidr|domain)$/.test(l.dataset.type)).map((l) => l.dataset.value);
        return vals[vals.length - 1]; })()`);
      clicked = { value: target, at: net.count, wall: Date.now() / 1000 };
      await shot('progress-cue');
      await clickRow(cdp, target);
      await sleep(300);
      await key(cdp, 'Escape');
    }
    if (!st.active && st.total && st.stats.queued === 0 && st.stats.inFlight === 0) { out.final = st; break; }
    if (Date.now() - t0 > 240000) { out.final = { timeout: true, ...st }; break; }
    await sleep(200);
  }
  out.cues = [...cues];
  const reqs = net.all();
  // Map every request to its IOC: a listed value, or a domain's resolved IP (counted as that domain's research).
  const targets = await evaluate(cdp, `(() => { const rows = [...document.querySelectorAll('#iocs li.ioc')].map((l) => ({ value: l.dataset.value, type: l.dataset.type, reserved: l.dataset.reserved || null }));
    return rows.map((r) => { let child = null; if (r.type === 'domain') { const e = NXI.lookup.run({ value: r.value, type: 'domain' }, null, { live: true }); child = e.sections && e.sections.resolved ? e.sections.resolved.ip : null; } return { ...r, child }; }); })()`);
  const decode = (u) => { try { return decodeURIComponent(u); } catch { return u; } };
  const esc = (v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const ownerOf = (url) => {
    const u = decode(url).replace(/^https?:\/\/[^/]+/, ''); // path and query only (dns.google is also a listed domain)
    const hit = (v) => new RegExp(`[/=]${esc(v)}(?:[/&]|$)`).test(u);
    const direct = targets.find((t) => hit(t.value));
    if (direct) return direct.value;
    const viaChild = targets.find((t) => t.child && hit(t.child));
    return viaChild ? viaChild.value + ' (resolved ' + viaChild.child + ')' : 'other:' + url;
  };
  const spans = [];
  reqs.forEach((r, i) => {
    const k = ownerOf(r.url).replace(/ \(resolved .*\)$/, '');
    let s = spans[spans.length - 1];
    if (!s || s.ioc !== k) spans.push((s = { ioc: k, first: r.start, last: r.end ?? r.start, n: 0, wallFirst: r.wall, idx: [] }));
    s.last = Math.max(s.last, r.end ?? r.start); s.n++; s.idx.push(i);
  });
  out.spans = spans.map((s, i) => ({ ioc: s.ioc, requests: s.n, startMs: Math.round((s.wallFirst * 1000) - pastedAt),
    gapAfterPreviousMs: i ? Math.round((s.first - spans[i - 1].last) * 1000) : null, durationMs: Math.round((s.last - s.first) * 1000) }));
  out.maxOverlapMs = Math.max(0, ...reqs.slice(1).map((r, i) => Math.round(((reqs[i].end ?? reqs[i].start) - r.start) * 1000)));
  out.firstRequestAfterPasteMs = reqs.length ? Math.round(reqs[0].wall * 1000 - pastedAt) : null;
  out.circl = reqs.filter((r) => /hashlookup/.test(r.url)).length;
  const reserved = targets.filter((t) => t.reserved).map((t) => t.value);
  out.reservedRequests = reqs.filter((r) => reserved.some((v) => new RegExp(`[/=]${esc(v)}(?:[/&]|$)`).test(decode(r.url).replace(/^https?:\/\/[^/]+/, '')))).length;
  out.reservedListed = reserved.length;
  out.eligible = targets.filter((t) => !t.reserved && t.type !== 'md5' && t.type !== 'sha1' && t.type !== 'sha256').map((t) => t.value);
  // Requests per IOC: each source once (a span split by the clicked IOC's jobs is still one research).
  out.requestsPerIoc = Object.fromEntries(out.eligible.map((v) => [v, spans.filter((s) => s.ioc === v).reduce((n, s) => n + s.n, 0)]));
  out.unattributed = spans.filter((s) => s.ioc.startsWith('other:')).map((s) => s.ioc);
  if (clicked) {
    const after = reqs.slice(clicked.at).map((r) => ownerOf(r.url).replace(/ \(resolved .*\)$/, ''));
    out.clickUnreached = { value: clicked.value, next: after.slice(0, 6), servedWithin2: after.slice(0, 2).includes(clicked.value) };
  }
  // Background spans: consecutive spans of different IOCs, except the clicked one, must be >= delay apart.
  const bgGaps = out.spans.filter((s, i) => i && s.ioc !== (clicked && clicked.value) && spans[i - 1].ioc !== (clicked && clicked.value)).map((s) => s.gapAfterPreviousMs);
  out.minBackgroundGapMs = bgGaps.length ? Math.min(...bgGaps) : null;
  out.requestTotal = reqs.length;

  // (b) a researched IOC opens complete with 0 new requests
  const researched = out.eligible[0];
  const mark = net.count;
  await clickRow(cdp, researched);
  out.researchedClick = await evaluate(cdp, `(() => { const c = document.querySelector('#card-root .card');
    return { value: ${JSON.stringify(researched)}, open: !!c, loading: c ? c.querySelectorAll('[data-state="loading"], .skeleton').length : null }; })()`);
  await sleep(1500);
  out.researchedClick.newRequests = net.count - mark;
  await shot('card-instant');
  await key(cdp, 'Escape');
  await sleep(300);

  // (d)+(e) Auto off, reload keeps it, paste makes 0 requests
  await evaluate(cdp, `document.getElementById('toggle-auto').click()`);
  out.afterToggleOff = await header();
  await shot('control-off');
  await evaluate(cdp, `document.getElementById('toggle-theme').click()`);
  await sleep(300);
  await shot('control-off');
  await evaluate(cdp, `document.getElementById('toggle-theme').click()`);
  const loaded = new Promise((r) => cdp.on('Page.loadEventFired', r));
  await cdp.send('Page.reload', { ignoreCache: false });
  await loaded;
  await sleep(500);
  out.afterReload = await header();
  const mark2 = net.count;
  await paste(cdp, text);
  await sleep(delay + 2500);
  out.autoOffPasteRequests = net.count - mark2;

  // (f) Auto on again, Live off while a background request is in flight
  await evaluate(cdp, `document.getElementById('toggle-auto').click()`);
  out.afterToggleOn = await header();
  await evaluate(cdp, `document.getElementById('toggle-theme').click()`);
  await sleep(300);
  await shot('control-on');
  await evaluate(cdp, `document.getElementById('toggle-theme').click()`);
  // Forget the cache by reloading, so the run starts again; then wait for a request in flight.
  const loaded2 = new Promise((r) => cdp.on('Page.loadEventFired', r));
  await cdp.send('Page.reload', { ignoreCache: false });
  await loaded2;
  await sleep(500);
  const mark3 = net.count;
  await paste(cdp, text);
  for (let i = 0; i < 100; i++) { const st = await status(); if (st.stats.inFlight > 0 && st.stats.requests >= 2) break; await sleep(50); }
  await evaluate(cdp, `document.getElementById('toggle-live').click()`);
  const offAt = net.count;
  out.liveOff = await header();
  await shot('control-disabled-live-off');
  await sleep(delay * 2 + 2000);
  const tail = net.since(mark3);
  out.liveOffRun = { beforeOff: offAt - mark3, afterOff: net.count - offAt,
    lastBeforeOff: tail[offAt - mark3 - 1] ? { url: tail[offAt - mark3 - 1].url, failed: tail[offAt - mark3 - 1].failed ?? null, status: tail[offAt - mark3 - 1].status ?? null } : null,
    status: await status() };
  out.console = logs;
  out.shots = shots;
  await rm(dir, { recursive: true, force: true });
  return out;
}

// ---------------------------------------------------------------- Phase 08c: research buttons on every row
// rows  [--shots dir]  row buttons vs the card footer (same set, order and hrefs), Defanged keeps raw hrefs, one aligned
//                      right-hand column at 1400/1280/860 px with no horizontal scroll, Tab order unchanged, trusted
//                      clicks on a row button (left and middle): new tab, opener null, 0 page requests, no copy, no card
//                      change, no selection change; screenshots in both themes, narrow, an added row.
//  rowperf [--root dir] render cost of the golden sample and a 500-row group (IocList.show to painted), median of 7.
const LONG_DOMAIN = 'a-rather-long-subdomain-label-used-to-test-wrapping.reporting.example.com';
async function rows(b, opts) {
  const { cdp } = b;
  const net = recordNetwork(cdp);
  const logs = consoleLog(cdp);
  const shots = [];
  async function shot(name) {
    if (!opts.shots) return;
    await mkdir(opts.shots, { recursive: true });
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
    const file = join(opts.shots, `NXI_phase08c-${name}.jpg`);
    await writeFile(file, Buffer.from(data, 'base64'));
    shots.push(file);
  }
  async function width(w) {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: 1, mobile: false });
    await sleep(400);
  }
  await openApp(cdp);
  await evaluate(cdp, `document.documentElement.getAttribute('data-theme') === 'light' && document.getElementById('toggle-theme').click()`);
  const sample = await readFile(join(APP, 'samples', 'NXI_mixed-sample.txt'), 'utf8');
  await paste(cdp, sample + '\nLong name: ' + LONG_DOMAIN + '\n');
  // An added row (as a card's Add would make it), so the ✕ + buttons layout is measured too.
  await evaluate(cdp, `NXI.iocList.addIocs(['one.one.one.one'], { from: '1.1.1.1', field: 'Hostnames' }).added.length`);
  await sleep(300);
  const out = {};
  // 1. Row buttons vs NXI.links.all and vs the card model's footer list.
  out.rowsVsCard = await evaluate(cdp, `(() => { const bad = []; let n = 0; const sets = {};
    for (const li of document.querySelectorAll('#iocs li.ioc')) { n++;
      const ioc = li.nxiIoc; const a = [...li.querySelectorAll('.row-launch a')];
      const card = NXI.card.buildModel(ioc, { status: 'done', sections: {}, sources: {} }, { mode: NXI.display.mode }).launch;
      const rowIds = a.map((x) => x.className.match(/row-launch-(\\w+)$/)[1]).join(' '); const cardIds = card.map((l) => l.id).join(' ');
      sets[ioc.type + (ioc.type === 'cidr' ? ' ' + ioc.value : '')] = a.map((x) => x.textContent).join(' · ');
      if (rowIds !== cardIds || a.some((x, i) => x.href !== card[i].href)) bad.push(ioc.value);
      if (a.some((x) => x.target !== '_blank' || x.rel !== 'noopener noreferrer' || x.tabIndex !== -1)) bad.push('attrs ' + ioc.value);
      const lastEl = li.lastElementChild; if (a.length && !lastEl.classList.contains('row-launch')) bad.push('not last ' + ioc.value);
    } return { rows: n, mismatches: bad, labelsByType: sets }; })()`);
  // 2. Defanged keeps raw hrefs.
  await evaluate(cdp, `document.getElementById('btn-defanged').click()`);
  await sleep(300);
  out.defanged = await evaluate(cdp, `(() => { const r = NXI.iocList.rowFor('8.8.8.8'); return { text: r.querySelector('.ioc-value').textContent,
    hrefs: [...r.querySelectorAll('.row-launch a')].map((a) => a.href) }; })()`);
  // 3. Alignment and horizontal scroll per width.
  const alignExpr = `(() => { const pane = document.getElementById('iocs'); const cols = {}; const rights = new Set(); let wrapped = 0;
    for (const li of pane.querySelectorAll('li.ioc')) { const g = li.querySelector('.row-launch'); if (!g) continue;
      const gr = g.getBoundingClientRect(); rights.add(Math.round(gr.right)); const v = li.querySelector('.ioc-value').getBoundingClientRect();
      if (gr.top >= v.bottom - 1) wrapped++;
      for (const a of g.children) { const id = a.className.match(/row-launch-(\\w+)$/)[1]; const r = a.getBoundingClientRect();
        (cols[id] = cols[id] || new Set()).add(Math.round(r.left) + '-' + Math.round(r.right)); } }
    const one = Object.fromEntries(Object.entries(cols).map(([k, v]) => [k, [...v]]));
    return { groupRightEdges: [...rights], columns: one, aligned: rights.size === 1 && Object.values(one).every((v) => v.length === 1),
      wrappedRows: wrapped, paneScrollWidth: pane.scrollWidth, paneClientWidth: pane.clientWidth, hScroll: pane.scrollWidth > pane.clientWidth,
      pageHScroll: document.documentElement.scrollWidth > document.documentElement.clientWidth }; })()`;
  out.layout = {};
  for (const w of [1400, 1280, 860]) { await width(w); out.layout[w] = await evaluate(cdp, alignExpr); }
  await width(1400);
  await evaluate(cdp, `document.getElementById('btn-raw').click()`);
  await sleep(300);
  await evaluate(cdp, `document.getElementById('iocs').scrollTop = 0`);
  await shot('list-row-buttons-dark');
  // 4. Keyboard: no row button is a tab stop; the rows still are.
  out.keyboard = await evaluate(cdp, `(() => { const p = document.getElementById('iocs');
    return { rowTabStops: p.querySelectorAll('li.ioc[tabindex="0"]').length, launchTabStops: [...p.querySelectorAll('.row-launch a')].filter((a) => a.tabIndex >= 0).length,
      launchLinks: p.querySelectorAll('.row-launch a').length, sampleName: p.querySelector('.row-launch a').getAttribute('aria-label') }; })()`);
  // 5. Trusted clicks on 8.8.8.8's VT button with the card open: new tab, 0 page requests, no copy, card unchanged, selection unchanged.
  await cdp.send('Target.setDiscoverTargets', { discover: true });
  const created = [];
  cdp.on('Target.targetCreated', (p) => { if (p.targetInfo.type === 'page') created.push(p.targetInfo.targetId); });
  await evaluate(cdp, `document.getElementById('toggle-live').getAttribute('aria-pressed') === 'true' && document.getElementById('toggle-live').click()`);
  await clickRow(cdp, '8.8.8.8');
  await sleep(600);
  await evaluate(cdp, `(() => { window.__copies = 0; const c = navigator.clipboard; if (c && c.writeText) { const w = c.writeText.bind(c); c.writeText = (t) => { window.__copies++; return w(t); }; }
    const e = document.execCommand.bind(document); document.execCommand = (...a) => { if (a[0] === 'copy') window.__copies++; return e(...a); }; return true; })()`);
  const before = await evaluate(cdp, `({ open: NXI.card.isOpen(), value: NXI.card.current() && NXI.card.current().value, selected: NXI.selection.count(), status: document.getElementById('status').textContent })`);
  out.clicks = [];
  for (const [site, button] of [['vt', 'left'], ['abuseipdb', 'middle']]) {
    const mark = net.count; const tabsBefore = created.length;
    const pt = await evaluate(cdp, `(() => { const a = NXI.iocList.rowFor('8.8.8.8').querySelector('.row-launch-${site}'); const r = a.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, href: a.href }; })()`);
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
      await cdp.send('Input.dispatchMouseEvent', { type, x: pt.x, y: pt.y, button, buttons: button === 'left' ? 1 : 4, clickCount: type === 'mouseMoved' ? 0 : 1 });
    }
    await sleep(2500);
    const after = await evaluate(cdp, `({ open: NXI.card.isOpen(), value: NXI.card.current() && NXI.card.current().value, selected: NXI.selection.count(), status: document.getElementById('status').textContent, copies: window.__copies })`);
    const tab = { opened: created.length - tabsBefore };
    if (tab.opened) {
      const id = created[created.length - 1];
      const list = await (await fetch(`http://127.0.0.1:${b.port}/json/list`)).json();
      const t = list.find((x) => x.id === id);
      tab.url = t && t.url;
      if (t && t.webSocketDebuggerUrl) {
        const c2 = await connect(t.webSocketDebuggerUrl);
        const r = await c2.send('Runtime.evaluate', { expression: `({ opener: window.opener === null, referrer: document.referrer, href: location.href })`, returnByValue: true });
        Object.assign(tab, r.result.value); c2.close();
      }
      await cdp.send('Target.closeTarget', { targetId: id });
    }
    out.clicks.push({ site, button, expectedHref: pt.href, pageRequests: net.count - mark, before, after, tab });
  }
  await key(cdp, 'Escape');
  await sleep(300);
  // 6. Screenshots: light theme, an added + selected row, narrow layout.
  await evaluate(cdp, `NXI.iocList.rowFor('one.one.one.one').nxiBox.click(); NXI.iocList.rowFor('8.8.8.8').nxiBox.click(); true`);
  await sleep(200);
  await shot('list-row-buttons-selected-added-dark');
  await evaluate(cdp, `document.getElementById('toggle-theme').click()`);
  await sleep(400);
  await shot('list-row-buttons-light');
  await evaluate(cdp, `(() => { const p = document.getElementById('iocs'); p.scrollTop = p.scrollHeight; })()`);
  await sleep(200);
  await shot('list-row-buttons-added-light');
  await width(860);
  await shot('narrow-860px-light');
  await width(1280);
  await evaluate(cdp, `document.getElementById('iocs').scrollTop = 0`);
  await shot('list-1280px-light');
  out.totalPageRequests = net.all().map((r) => r.url);
  out.console = logs;
  out.shots = shots;
  return out;
}

async function rowperf(b) {
  const { cdp } = b;
  await openApp(cdp);
  const sample = await readFile(join(APP, 'samples', 'NXI_mixed-sample.txt'), 'utf8');
  const ips = [];
  for (const p of ['192.0.2', '198.51.100']) for (let i = 1; i < 251; i++) ips.push(`${p}.${i}`);
  const measure = (text) => evaluate(cdp, `(async () => { const text = ${JSON.stringify(text)}; const res = NXI.extract.extract(text); const t = [];
    const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    for (let i = 0; i < 8; i++) { NXI.iocList.show(NXI.extract.extract('')); await frame();
      const a = performance.now(); NXI.iocList.show(res); const sync = performance.now() - a; await frame(); t.push({ sync, painted: performance.now() - a }); }
    t.shift(); const med = (k) => { const v = t.map((x) => x[k]).sort((x, y) => x - y); return Math.round(v[v.length >> 1] * 10) / 10; };
    return { rows: document.querySelectorAll('#iocs li.ioc').length, anchors: document.querySelectorAll('#iocs .row-launch a').length, syncMedianMs: med('sync'), paintedMedianMs: med('painted') }; })()`);
  return { golden: await measure(sample), group500: await measure(ips.join('\n')) };
}

// ---------------------------------------------------------------- main
const [which, scenario = 'matrix', ...rest] = process.argv.slice(2);
const bin = BINARIES[which] || which;
if (!bin || !existsSync(bin)) { console.error('usage: node scripts/qa_browser.mjs <chromium|brave|path> <matrix|links|static|perf|hostile|a11y|cidr|auto|abuse|rows|rowperf> [--iocs a,b] [--wrap off] [--shots dir] [--root dir] [--delay ms]'); process.exit(2); }
const opts = {};
for (let i = 0; i < rest.length; i += 2) {
  if (rest[i] === '--iocs') opts.iocs = rest[i + 1].split(',');
  if (rest[i] === '--wrap') opts.wrap = rest[i + 1];
  if (rest[i] === '--shots') opts.shots = resolve(rest[i + 1]);
  if (rest[i] === '--delay') opts.delay = rest[i + 1];
  if (rest[i] === '--root') APP = resolve(rest[i + 1]); // test another checkout or an unzipped release (perf baseline: main)
}
const SCENARIOS = { matrix, links, static: staticChecks, perf, hostile, a11y, cidr, auto, abuse, rows, rowperf };
const b = await launch(bin);
b.bin = bin;
// Phase 08a: every scenario but `auto` measures click-only behaviour, as in 1.0.0 (a fresh profile would default to on).
if (scenario !== 'auto') {
  await b.cdp.send('Page.enable');
  await b.cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { if (localStorage.getItem('nxi.auto') === null) localStorage.setItem('nxi.auto', 'false'); } catch (e) {}` });
}
try {
  const started = new Date();
  const result = await SCENARIOS[scenario](b, opts);
  console.log(JSON.stringify({ browser: b.version.Browser, userAgent: b.version['User-Agent'], scenario, started: started.toString(), result }, null, 1));
} finally {
  await b.close();
}
