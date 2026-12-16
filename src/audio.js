// NXI audio.js: optional Web Audio blips (Nx-Bookmarks voices, spec §4.6 B5), off by default (R16). -> NXI.audio
// No DOM access at load time. The AudioContext is created only by prime(), on a user gesture, and only while Sounds is on.
(function (root) {
  'use strict';
  const NXI = (root.NXI = root.NXI || {});

  const MAX_GAIN = 0.05;
  const HOVER_GAP_MS = 60;
  // [oscillator type, start Hz, end Hz, seconds, gain]
  const VOICES = {
    hover: [['sine', 1500, 2100, 0.05, 0.04]],
    click: [['triangle', 700, 380, 0.11, 0.05], ['sine', 2600, 1800, 0.03, 0.025]],
  };
  // Slight pitch per IOC type: IPs as recorded, domains a little higher, hashes a little lower.
  const PITCH = { ipv4: 1, ipv6: 1, cidr: 1, domain: 1.12, md5: 0.89, sha1: 0.89, sha256: 0.89 };

  let ctx = null;
  let lastHover = -Infinity;

  function enabled() { return !!(NXI.prefs && NXI.prefs.sound && NXI.prefs.sound.on); }
  function clock() { return root.performance && typeof root.performance.now === 'function' ? root.performance.now() : Date.now(); }

  // Pure: the oscillators one blip plays.
  function plan(kind, type) {
    const k = PITCH[type] || 1;
    return (VOICES[kind] || []).map(function (v) {
      return { type: v[0], from: v[1] * k, to: v[2] * k, duration: v[3], gain: Math.min(v[4], MAX_GAIN) };
    });
  }

  // Create or resume the AudioContext. Call from a user gesture (autoplay policy); a no-op while Sounds is off.
  function prime() {
    if (!enabled()) return false;
    try {
      if (!ctx) {
        const Ctor = root.AudioContext || root.webkitAudioContext;
        if (typeof Ctor !== 'function') return false;
        ctx = new Ctor();
      }
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        const p = ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(function () { /* stay silent */ });
      }
      return true;
    } catch (e) {
      ctx = null;
      return false;
    }
  }

  function play(kind, type) {
    if (!enabled() || !ctx || ctx.state !== 'running') return false;
    try {
      const t = ctx.currentTime;
      plan(kind, type).forEach(function (v) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = v.type;
        osc.frequency.setValueAtTime(v.from, t);
        osc.frequency.exponentialRampToValueAtTime(v.to, t + v.duration);
        gain.gain.setValueAtTime(v.gain, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + v.duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + v.duration + 0.02);
      });
      return true;
    } catch (e) {
      return false; // no sound under any error
    }
  }

  // Row hover or focus: at most one blip per 60 ms. `at` (ms) is for tests.
  function hover(type, at) {
    const t = typeof at === 'number' ? at : clock();
    if (t - lastHover < HOVER_GAP_MS) return false;
    if (!enabled() || !ctx) return false;
    lastHover = t;
    return play('hover', type);
  }

  function click(type) { return play('click', type); }

  NXI.audio = {
    prime: prime,
    hover: hover,
    click: click,
    plan: plan,
    MAX_GAIN: MAX_GAIN,
    HOVER_GAP_MS: HOVER_GAP_MS,
    _context: function () { return ctx; },
    _reset: function () { ctx = null; lastHover = -Infinity; },
  };
})(globalThis);
