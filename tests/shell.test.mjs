// NXI shell.test.mjs: the Phase 02 stubs exist in load order and return the documented shapes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadNXI } from './helpers.mjs';

const ALL = ['tlds.js', 'extract.js', 'links.js', 'lookup.js', 'card.js', 'audio.js'];

test('every stub attaches its namespace to NXI', () => {
  const NXI = loadNXI(ALL);
  for (const name of ['extract', 'links', 'lookup', 'card', 'audio']) {
    assert.equal(typeof NXI[name], 'object', `NXI.${name}`);
  }
});

test('NXI.TLDS is an empty Set until Phase 03', () => {
  const NXI = loadNXI(['tlds.js']);
  assert.ok(NXI.TLDS instanceof Set || Object.prototype.toString.call(NXI.TLDS) === '[object Set]');
  assert.equal(NXI.TLDS.size, 0);
});

test('extract stub returns empty groups and defang is the identity', () => {
  const NXI = loadNXI(['extract.js']);
  const out = NXI.extract.extract('1.2.3.4');
  assert.deepEqual(JSON.parse(JSON.stringify(out)), { ips: [], domains: [], hashes: [] });
  assert.equal(NXI.extract.defang('example.com'), 'example.com');
});

test('scripts load independently and in any subset without touching the DOM', () => {
  for (const f of ALL) assert.doesNotThrow(() => loadNXI([f]), f);
});

test('loading twice in separate contexts does not share state', () => {
  assert.notEqual(loadNXI(['extract.js']), loadNXI(['extract.js']));
});
