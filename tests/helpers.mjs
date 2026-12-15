// NXI helpers.mjs: load classic src/ scripts into one fresh node:vm context and return its NXI namespace;
// plus a virtual clock and a fake fetch (moved here from lookup.test.mjs in Phase 05, shared with card.test.mjs).
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const srcDir = new URL('../src/', import.meta.url);

// `globals` (optional) are copied into the context first, e.g. a fake fetch and fake timers for lookup.js.
export function loadNXI(files, globals = {}) {
  const context = vm.createContext({ ...globals });
  context.globalThis = context;
  for (const file of files) {
    vm.runInContext(readFileSync(new URL(file, srcDir), 'utf8'), context, { filename: `src/${file}` });
  }
  return context.NXI;
}

// ---------------------------------------------------------------- virtual clock + fake fetch
export function fakeClock() {
  let now = 0;
  let seq = 0;
  const timers = [];
  const flush = async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setImmediate(r)); };
  return {
    now: () => now,
    setTimeout(fn, ms) { const id = ++seq; timers.push({ id, at: now + (ms || 0), fn }); return id; },
    clearTimeout(id) { const i = timers.findIndex((t) => t.id === id); if (i !== -1) timers.splice(i, 1); },
    // Run timers in time order until nothing is left (or a limit), flushing promise jobs in between.
    async runAll(limit = 10000, partial = false) {
      for (let n = 0; n < limit; n++) {
        await flush();
        if (timers.length === 0) return;
        timers.sort((a, b) => a.at - b.at || a.id - b.id);
        const t = timers.shift();
        now = Math.max(now, t.at);
        t.fn();
      }
      await flush();
      if (!partial) throw new Error('clock limit');
    },
  };
}

// routes: [ [RegExp|string, { status, body } | 'network' | 'hang' | fn(url)] ]. Unmatched URLs answer 'network'.
export function fakeFetch(clock, routes, latency = 40) {
  const log = [];
  let inFlight = 0;
  let maxInFlight = 0;
  const fetch = (url, init) => {
    log.push({ url, init, at: clock.now() });
    inFlight++;
    maxInFlight = Math.max(maxInFlight, inFlight);
    const route = routes.find(([m]) => (typeof m === 'string' ? url === m : m.test(url)));
    let answer = route ? route[1] : 'network';
    if (typeof answer === 'function') answer = answer(url);
    return new Promise((resolve, reject) => {
      const done = (fn) => { inFlight--; fn(); };
      if (answer === 'hang') {
        init.signal.addEventListener('abort', () => done(() => reject(new Error('AbortError'))));
        return;
      }
      clock.setTimeout(() => {
        if (answer === 'network') return done(() => reject(new TypeError('Failed to fetch')));
        const text = typeof answer.body === 'string' ? answer.body : JSON.stringify(answer.body);
        done(() => resolve({ status: answer.status, text: async () => text }));
      }, latency);
    });
  };
  return { fetch, log, stats: () => ({ maxInFlight }) };
}
