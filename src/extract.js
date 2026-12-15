// NXI extract.js: pure extraction: refang, match, classify, dedupe, group, defang (Phase 03).
// Stub from Phase 02: no DOM access at load time; attaches to globalThis.NXI.
(function (root) {
  'use strict';
  const NXI = (root.NXI = root.NXI || {});
  NXI.extract = {
    extract(text) { return { ips: [], domains: [], hashes: [] }; },
    defang(value) { return value; },
  };
})(globalThis);
