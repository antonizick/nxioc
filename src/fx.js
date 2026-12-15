// NXI fx.js: animated canvas background (grid, drifting linked particles, pointer halo, scan line) -> NXI.fx.
// Ported from Nick's Nx-Bookmarks page (ADR-0013). Decorative only: aria-hidden canvas, off under reduced motion.
(function (root) {
  'use strict';
  const NXI = (root.NXI = root.NXI || {});

  const FX = {
    grid: 60,           // px between grid lines
    maxLinkDist: 120,   // px: particles closer than this are joined by a line
    mouseRadius: 150,   // px: particles near the pointer are pushed away and linked to it
    minParticles: 40,
    maxParticles: 120,
    areaPerParticle: 15000,
    scanSpeed: 0.5,     // px per frame
  };

  function start(canvas) {
    const ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx) return null;
    const doc = root.document;
    let W = 0, H = 0, particles = [], scanY = 0, raf = 0, running = false;
    const mouse = { x: -9999, y: -9999 };
    const colors = { accent: '#3b6cf6', muted: '#6b7690' };

    function readColors() {
      const cs = root.getComputedStyle(doc.documentElement);
      colors.accent = cs.getPropertyValue('--fx-accent').trim() || colors.accent;
      colors.muted = cs.getPropertyValue('--fx-muted').trim() || colors.muted;
    }

    function newParticle() {
      return {
        x: Math.random() * W, y: Math.random() * H,
        vx: (Math.random() - 0.5) * 0.3, vy: (Math.random() - 0.5) * 0.3,
        r: Math.random() * 1.2 + 0.6,
      };
    }

    function resize() {
      const dpr = Math.min(root.devicePixelRatio || 1, 2);
      W = root.innerWidth;
      H = root.innerHeight;
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.round(Math.min(FX.maxParticles, Math.max(FX.minParticles, (W * H) / FX.areaPerParticle)));
      particles = [];
      for (let i = 0; i < count; i++) particles.push(newParticle());
    }

    function drawGrid() {
      ctx.globalAlpha = 0.06;
      ctx.strokeStyle = colors.muted;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x < W; x += FX.grid) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); }
      for (let y = 0; y < H; y += FX.grid) { ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); }
      ctx.stroke();
    }

    function updateParticles() {
      const R = FX.mouseRadius;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const dx = p.x - mouse.x, dy = p.y - mouse.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < R && d > 0) {
          const f = (1 - d / R) * 0.05;
          p.vx += (dx / d) * f;
          p.vy += (dy / d) * f;
        }
        p.vx = (p.vx + (Math.random() - 0.5) * 0.01) * 0.98;
        p.vy = (p.vy + (Math.random() - 0.5) * 0.01) * 0.98;
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < -10) p.x = W + 10;
        if (p.x > W + 10) p.x = -10;
        if (p.y < -10) p.y = H + 10;
        if (p.y > H + 10) p.y = -10;
      }
    }

    function drawLinks() {
      const D = FX.maxLinkDist;
      ctx.strokeStyle = colors.accent;
      ctx.lineWidth = 0.7;
      for (let i = 0; i < particles.length; i++) {
        const a = particles[i];
        for (let j = i + 1; j < particles.length; j++) {
          const b = particles[j];
          const dx = a.x - b.x, dy = a.y - b.y;
          if (Math.abs(dx) > D || Math.abs(dy) > D) continue;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d < D) {
            ctx.globalAlpha = (1 - d / D) * 0.35;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }
    }

    function drawParticles() {
      ctx.fillStyle = colors.accent;
      ctx.globalAlpha = 0.75;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function drawPointer() {
      if (mouse.x < -999) return;
      const R = FX.mouseRadius;
      ctx.strokeStyle = colors.accent;
      ctx.lineWidth = 0.9;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const dx = p.x - mouse.x, dy = p.y - mouse.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < R) {
          ctx.globalAlpha = (1 - d / R) * 0.6;
          ctx.beginPath();
          ctx.moveTo(mouse.x, mouse.y);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }
      }
      const g = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, 80);
      g.addColorStop(0, colors.accent);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(mouse.x, mouse.y, 80, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawScan() {
      scanY = (scanY + FX.scanSpeed) % (H + 240);
      const y = scanY - 120;
      const g = ctx.createLinearGradient(0, y, 0, y + 120);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.5, colors.accent);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.08;
      ctx.fillStyle = g;
      ctx.fillRect(0, y, W, 120);
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = colors.accent;
      ctx.fillRect(0, y + 60, W, 1);
    }

    function frame() {
      if (!running) return;
      ctx.clearRect(0, 0, W, H);
      drawGrid();
      updateParticles();
      drawLinks();
      drawParticles();
      drawPointer();
      drawScan();
      ctx.globalAlpha = 1;
      raf = root.requestAnimationFrame(frame);
    }

    function play() {
      if (running) return;
      running = true;
      canvas.hidden = false;
      raf = root.requestAnimationFrame(frame);
    }

    function stop(clear) {
      running = false;
      root.cancelAnimationFrame(raf);
      if (clear) { ctx.clearRect(0, 0, W, H); canvas.hidden = true; }
    }

    const reduce = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : null;
    function sync() {
      if ((reduce && reduce.matches) || doc.hidden) stop(reduce && reduce.matches);
      else play();
    }

    root.addEventListener('resize', resize);
    root.addEventListener('pointermove', function (e) { mouse.x = e.clientX; mouse.y = e.clientY; });
    doc.documentElement.addEventListener('pointerleave', function () { mouse.x = -9999; mouse.y = -9999; });
    doc.addEventListener('visibilitychange', sync);
    if (reduce && reduce.addEventListener) reduce.addEventListener('change', sync);
    new root.MutationObserver(readColors).observe(doc.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    readColors();
    resize();
    sync();
    return { stop: function () { stop(true); }, play: play, isRunning: function () { return running; } };
  }

  NXI.fx = { config: FX, controller: null };
  const doc = root.document;
  const canvas = doc && typeof doc.getElementById === 'function' ? doc.getElementById('bg-fx') : null;
  if (canvas) NXI.fx.controller = start(canvas);
})(globalThis);
