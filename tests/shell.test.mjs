// NXI shell.test.mjs: every script attaches its namespace, loads without a DOM and returns the documented shapes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadNXI } from './helpers.mjs';

const ALL = ['tlds.js', 'extract.js', 'links.js', 'lookup.js', 'card.js', 'audio.js', 'fx.js'];

test('every stub attaches its namespace to NXI', () => {
  const NXI = loadNXI(ALL);
  for (const name of ['extract', 'links', 'lookup', 'card', 'audio']) {
    assert.equal(typeof NXI[name], 'object', `NXI.${name}`);
  }
});

test('NXI.TLDS is a populated Set of lower-case TLDs (Phase 03 snapshot)', () => {
  const NXI = loadNXI(['tlds.js']);
  assert.ok(NXI.TLDS instanceof Set || Object.prototype.toString.call(NXI.TLDS) === '[object Set]');
  assert.ok(NXI.TLDS.size > 1000, `size ${NXI.TLDS.size}`);
  for (const t of NXI.TLDS) assert.match(t, /^(?:[a-z]{2,63}|xn--[a-z0-9-]+)$/);
});

test('extract returns the documented shape', () => {
  const NXI = loadNXI(['tlds.js', 'extract.js']);
  const out = JSON.parse(JSON.stringify(NXI.extract.extract('8.8.8.8')));
  assert.deepEqual(out, { ips: [{ value: '8.8.8.8', type: 'ipv4' }], cidrs: [], domains: [], hashes: [], total: 1, truncated: false });
});

test('app.js loads without a DOM and exposes the clipboard helpers', () => {
  const NXI = loadNXI(['tlds.js', 'extract.js', 'app.js']);
  assert.equal(typeof NXI.app.copyText, 'function');
  assert.equal(NXI.iocList, undefined);
});

test('scripts load independently and in any subset without touching the DOM', () => {
  for (const f of ALL) assert.doesNotThrow(() => loadNXI([f]), f);
});

test('loading twice in separate contexts does not share state', () => {
  assert.notEqual(loadNXI(['extract.js']), loadNXI(['extract.js']));
});

test('fx.js loads without a DOM and starts nothing', () => {
  const NXI = loadNXI(['fx.js']);
  assert.equal(typeof NXI.fx.config, 'object');
  assert.equal(NXI.fx.controller, null);
  assert.equal(NXI.fx.config.maxLinkDist, 120);
});
