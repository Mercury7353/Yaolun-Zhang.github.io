/* Homepage interactions: the agent swarm, story chapters, paper filters. No dependencies. */
(() => {
  'use strict';

  const root = document.documentElement;
  root.classList.add('js');

  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('is-ready')));

  /* ─────────────────────────── The swarm ───────────────────────────
     A fixed canvas of "agents". In free mode they drift and link up; inside
     the story each chapter pulls them into a formation that pictures it. */

  const COLORS = {
    paper: [244, 243, 234],
    blue: [96, 134, 255],
    lime: [215, 255, 47],
  };

  // Formations are drawn in a unit square, then sampled into particle targets.
  const SHAPES = {
    // One agent in the middle, its mentors in orbit.
    orbit(c, R) {
      c.lineWidth = R * 0.012;
      circle(c, R, 0.5, 0.5, 0.4, false);
      circle(c, R, 0.5, 0.5, 0.235, false);
      circle(c, R, 0.5, 0.5, 0.09, true);
      [0.3, 2.2, 4.3].forEach((a) => circle(c, R, 0.5 + Math.cos(a) * 0.4, 0.5 + Math.sin(a) * 0.4, 0.05, true));
      [1.2, 3.4, 5.4].forEach((a) => circle(c, R, 0.5 + Math.cos(a) * 0.235, 0.5 + Math.sin(a) * 0.235, 0.03, true));
    },
    // A benchmark: a matrix of tasks, the solved ones marked.
    grid(c, R) {
      const n = 4, cell = 0.17, gap = 0.075, start = 0.5 - (n * cell + (n - 1) * gap) / 2;
      const solved = new Set([0, 2, 5, 7, 9, 10, 14]);
      for (let r = 0; r < n; r++) {
        for (let q = 0; q < n; q++) {
          const x = (start + q * (cell + gap)) * R, y = (start + r * (cell + gap)) * R;
          c.lineWidth = R * 0.016;
          c.strokeRect(x, y, cell * R, cell * R);
          if (solved.has(r * n + q)) c.fillRect(x + cell * R * 0.28, y + cell * R * 0.28, cell * R * 0.44, cell * R * 0.44);
        }
      }
    },
    // A finite state machine: states and the transitions between them.
    graph(c, R) {
      const nodes = [[0.5, 0.13], [0.86, 0.38], [0.73, 0.82], [0.27, 0.82], [0.14, 0.38], [0.5, 0.52]];
      const edges = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [5, 0], [5, 2], [5, 3], [1, 5], [4, 5]];
      c.lineWidth = R * 0.011;
      edges.forEach(([a, b]) => {
        c.beginPath();
        c.moveTo(nodes[a][0] * R, nodes[a][1] * R);
        c.lineTo(nodes[b][0] * R, nodes[b][1] * R);
        c.stroke();
      });
      nodes.forEach(([x, y], i) => {
        c.globalCompositeOperation = 'destination-out';
        circle(c, R, x, y, 0.085, true);
        c.globalCompositeOperation = 'source-over';
        c.lineWidth = R * 0.014;
        circle(c, R, x, y, 0.075, i === 5);
        if (i !== 5) circle(c, R, x, y, 0.022, true);
      });
    },
    // A film strip. The agent picks the few frames worth watching.
    frames(c, R) {
      const cols = 4, rows = 3, w = 0.19, h = 0.15, gx = 0.065, gy = 0.11;
      const x0 = 0.5 - (cols * w + (cols - 1) * gx) / 2, y0 = 0.5 - (rows * h + (rows - 1) * gy) / 2;
      const picked = new Set([1, 6, 8]);
      for (let r = 0; r < rows; r++) {
        for (let q = 0; q < cols; q++) {
          const x = (x0 + q * (w + gx)) * R, y = (y0 + r * (h + gy)) * R, on = picked.has(r * cols + q);
          c.lineWidth = R * (on ? 0.03 : 0.012);
          c.strokeRect(x, y, w * R, h * R);
          if (on) {
            c.beginPath();
            c.moveTo(x + w * R * 0.38, y + h * R * 0.27);
            c.lineTo(x + w * R * 0.68, y + h * R * 0.5);
            c.lineTo(x + w * R * 0.38, y + h * R * 0.73);
            c.closePath();
            c.fill();
          }
        }
      }
    },
    // The loop, closed.
    loop(c, R) {
      c.lineWidth = R * 0.05;
      c.lineCap = 'round';
      c.beginPath();
      for (let i = 0; i <= 200; i++) {
        const t = (i / 200) * Math.PI * 2, d = 1 + Math.sin(t) ** 2;
        const x = 0.5 + (0.47 * Math.cos(t)) / d, y = 0.5 + (0.47 * Math.sin(t) * Math.cos(t)) / d * 1.25;
        if (i) c.lineTo(x * R, y * R); else c.moveTo(x * R, y * R);
      }
      c.stroke();
    },
    // </>
    code(c, R) {
      c.lineWidth = R * 0.055;
      c.lineCap = 'round';
      c.lineJoin = 'round';
      const line = (pts) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x * R, y * R) : c.moveTo(x * R, y * R))); c.stroke(); };
      line([[0.3, 0.27], [0.07, 0.5], [0.3, 0.73]]);
      line([[0.7, 0.27], [0.93, 0.5], [0.7, 0.73]]);
      line([[0.58, 0.18], [0.42, 0.82]]);
    },
    // ?
    question(c, R) {
      c.font = `${R * 1.18}px "Instrument Serif", Georgia, serif`;
      c.textAlign = 'center';
      c.textBaseline = 'alphabetic';
      c.fillText('?', R * 0.5, R * 0.9);
    },
  };

  function circle(c, R, x, y, r, fill) {
    c.beginPath();
    c.arc(x * R, y * R, r * R, 0, Math.PI * 2);
    if (fill) c.fill(); else c.stroke();
  }

  const swarm = (() => {
    const canvas = $('#swarm');
    if (!canvas || !canvas.getContext) return { setShape() {}, setDim() {} };
    const ctx = canvas.getContext('2d');

    let W = 0, H = 0, dpr = 1;
    let parts = [];
    let shape = 'free';
    let dim = 1, dimTarget = 1;
    let running = false, last = 0;
    const pointer = { x: -9999, y: -9999, on: false };
    const cache = new Map();

    function stage() {
      if (W >= 900) {
        const s = Math.min(W * 0.4, H * 0.64);
        return { x: W * 0.72 - s / 2, y: H * 0.5 - s / 2, s };
      }
      const s = Math.min(W * 0.72, H * 0.3);
      return { x: W / 2 - s / 2, y: H * 0.245 - s / 2, s };
    }

    function sample(name) {
      if (cache.has(name)) return cache.get(name);
      const R = 240;
      const off = document.createElement('canvas');
      off.width = off.height = R;
      const c = off.getContext('2d', { willReadFrequently: true });
      c.fillStyle = c.strokeStyle = '#fff';
      SHAPES[name](c, R);
      const data = c.getImageData(0, 0, R, R).data;
      const pts = [];
      for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) if (data[(y * R + x) * 4 + 3] > 110) pts.push(x / R, y / R);
      cache.set(name, pts);
      return pts;
    }

    function assign() {
      const useShape = shape !== 'free' && SHAPES[shape];
      const pts = useShape ? sample(shape) : null;
      const st = stage();
      const total = pts ? pts.length / 2 : 0;
      parts.forEach((p) => {
        if (pts && total && p.crew) {
          const k = Math.floor(Math.random() * total) * 2;
          p.tx = st.x + (pts[k] + (Math.random() - 0.5) / 240) * st.s;
          p.ty = st.y + (pts[k + 1] + (Math.random() - 0.5) / 240) * st.s;
          p.has = true;
        } else {
          p.has = false;
        }
      });
      if (reduceMotion) {
        parts.forEach((p) => { if (p.has) { p.x = p.tx; p.y = p.ty; } });
        draw(0);
      }
    }

    function make() {
      const r = Math.random();
      return {
        x: Math.random() * W, y: Math.random() * H,
        vx: (Math.random() - 0.5) * 0.4, vy: (Math.random() - 0.5) * 0.4,
        tx: 0, ty: 0, has: false,
        crew: Math.random() < 0.84,     // joins formations; the rest stay as drifting dust
        linker: Math.random() < 0.34,   // draws links in free mode
        seed: Math.random() * 1000,
        size: 0.7 + Math.random() * 1.5,
        tone: r < 0.07 ? 'lime' : r < 0.36 ? 'blue' : 'paper',
        alpha: 0.35 + Math.random() * 0.6,
      };
    }

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const want = Math.round(clamp((W * H) / 1450, 380, 920));
      while (parts.length < want) parts.push(make());
      parts.length = want;
      assign();
    }

    function step(t, dt) {
      const k = Math.min(dt / 16.7, 2.5);
      const inShape = shape !== 'free';
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        if (p.has) {
          const tx = p.tx + Math.cos(t * 0.0011 + p.seed) * 2.4;
          const ty = p.ty + Math.sin(t * 0.0013 + p.seed * 1.7) * 2.4;
          p.vx += (tx - p.x) * 0.014 * k;
          p.vy += (ty - p.y) * 0.014 * k;
          p.vx *= 0.86; p.vy *= 0.86;
        } else {
          const a = (Math.sin(p.x * 0.0021 + t * 0.00013) + Math.cos(p.y * 0.0027 - t * 0.00017) + Math.sin((p.x + p.y) * 0.0013 + p.seed)) * Math.PI;
          p.vx += Math.cos(a) * 0.012 * k;
          p.vy += Math.sin(a) * 0.012 * k;
          p.vx *= 0.985; p.vy *= 0.985;
        }
        if (pointer.on) {
          const dx = p.x - pointer.x, dy = p.y - pointer.y, d2 = dx * dx + dy * dy;
          if (p.has) {
            if (d2 < 120 * 120) { const d = Math.sqrt(d2) || 1, f = (1 - d / 120) * 1.9 * k; p.vx += (dx / d) * f; p.vy += (dy / d) * f; }
          } else if (!inShape && d2 < 230 * 230) {
            // Gather around the pointer, but keep a little distance: a team around a task.
            const d = Math.sqrt(d2) || 1, f = (d > 80 ? -0.03 : 0.09) * k;
            p.vx += (dx / d) * f; p.vy += (dy / d) * f;
          }
        }
        p.x += p.vx * k; p.y += p.vy * k;
        if (!p.has) {
          if (p.x < -20) p.x = W + 20; else if (p.x > W + 20) p.x = -20;
          if (p.y < -20) p.y = H + 20; else if (p.y > H + 20) p.y = -20;
        }
      }
      dim += (dimTarget - dim) * 0.06 * k;
    }

    function draw() {
      ctx.clearRect(0, 0, W, H);
      const inShape = shape !== 'free';
      const reach = inShape ? clamp(stage().s * 0.058, 13, 21) : 118;

      // Links, found through a coarse spatial hash.
      const cell = reach, cols = Math.ceil(W / cell) + 2;
      const buckets = new Map();
      const linked = [];
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        if (inShape ? !p.has : !p.linker) continue;
        const key = (Math.floor(p.y / cell) + 1) * cols + Math.floor(p.x / cell) + 1;
        let b = buckets.get(key);
        if (!b) buckets.set(key, (b = []));
        b.push(p);
        linked.push(p, key);
      }
      const bands = [[], [], []];
      for (let i = 0; i < linked.length; i += 2) {
        const p = linked[i], key = linked[i + 1];
        for (let oy = 0; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            if (oy === 0 && ox < 0) continue;
            const b = buckets.get(key + oy * cols + ox);
            if (!b) continue;
            for (let j = 0; j < b.length; j++) {
              const q = b[j];
              if (q === p || (oy === 0 && ox === 0 && q.seed <= p.seed)) continue;
              const dx = p.x - q.x, dy = p.y - q.y, d2 = dx * dx + dy * dy;
              if (d2 > reach * reach) continue;
              const n = 1 - Math.sqrt(d2) / reach;
              bands[n > 0.66 ? 2 : n > 0.33 ? 1 : 0].push(p.x, p.y, q.x, q.y);
            }
          }
        }
      }
      ctx.lineWidth = 1;
      const [br, bg, bb] = COLORS.blue;
      bands.forEach((seg, i) => {
        if (!seg.length) return;
        ctx.strokeStyle = `rgba(${br},${bg},${bb},${((inShape ? 0.2 : 0.11) * (i + 1) * dim).toFixed(3)})`;
        ctx.beginPath();
        for (let s = 0; s < seg.length; s += 4) { ctx.moveTo(seg[s], seg[s + 1]); ctx.lineTo(seg[s + 2], seg[s + 3]); }
        ctx.stroke();
      });

      // Links to the pointer: the task the agents gather around.
      if (pointer.on && !inShape) {
        const [lr, lg, lb] = COLORS.lime;
        ctx.strokeStyle = `rgba(${lr},${lg},${lb},${(0.2 * dim).toFixed(3)})`;
        ctx.beginPath();
        for (let i = 0; i < parts.length; i++) {
          const p = parts[i], dx = p.x - pointer.x, dy = p.y - pointer.y;
          if (dx * dx + dy * dy < 150 * 150) { ctx.moveTo(pointer.x, pointer.y); ctx.lineTo(p.x, p.y); }
        }
        ctx.stroke();
      }

      // Agents, batched by tone and two alpha levels.
      for (const tone of ['paper', 'blue', 'lime']) {
        const [r, g, b] = COLORS[tone];
        for (let level = 0; level < 2; level++) {
          ctx.fillStyle = `rgba(${r},${g},${b},${((level ? 0.92 : 0.46) * dim).toFixed(3)})`;
          ctx.beginPath();
          for (let i = 0; i < parts.length; i++) {
            const p = parts[i];
            if (p.tone !== tone || (p.alpha > 0.65 ? 1 : 0) !== level) continue;
            const s = p.has ? p.size * 0.9 : inShape ? p.size * 0.6 : p.size;
            ctx.moveTo(p.x + s, p.y);
            ctx.arc(p.x, p.y, s, 0, Math.PI * 2);
          }
          ctx.fill();
        }
      }
    }

    function frame(t) {
      if (!running) return;
      const dt = last ? Math.min(t - last, 60) : 16.7;
      last = t;
      step(t, dt);
      draw();
      requestAnimationFrame(frame);
    }

    function start() { if (running || reduceMotion) return; running = true; last = 0; requestAnimationFrame(frame); }
    function stop() { running = false; }

    const canHover = window.matchMedia('(hover: hover)').matches;
    window.addEventListener('pointermove', (e) => { pointer.x = e.clientX; pointer.y = e.clientY; pointer.on = canHover && e.pointerType !== 'touch'; }, { passive: true });
    document.addEventListener('pointerleave', () => { pointer.on = false; });
    window.addEventListener('pointerdown', (e) => {
      if (e.target.closest('a, button, dialog')) return;
      parts.forEach((p) => {
        const dx = p.x - e.clientX, dy = p.y - e.clientY, d = Math.hypot(dx, dy) || 1;
        if (d < 300) { const f = (1 - d / 300) * 15; p.vx += (dx / d) * f; p.vy += (dy / d) * f; }
      });
    }, { passive: true });

    let resizeTimer = 0;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => { if (window.innerWidth !== W || Math.abs(window.innerHeight - H) > 120) { cache.clear(); resize(); } }, 150);
    });
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));

    resize();
    if (reduceMotion) draw(); else start();
    // The "?" needs the display face; resample once it is in.
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { cache.delete('question'); if (shape === 'question') assign(); });

    return {
      setShape(name) { if (name === shape) return; shape = name; assign(); },
      setDim(v) { dimTarget = v; if (reduceMotion) { dim = v; draw(); } },
    };
  })();

  /* ─────────────────────────── Scroll state ─────────────────────────── */

  const nav = $('#nav');
  const bar = $('#progress-bar');
  const story = $('#story');
  const rail = $('.story-rail');
  const chapters = $$('.chapter');

  function onScroll() {
    const y = window.scrollY, vh = window.innerHeight;
    const max = document.documentElement.scrollHeight - vh;
    if (bar) bar.style.transform = `scaleX(${max > 0 ? clamp(y / max, 0, 1) : 0})`;
    if (nav) nav.classList.toggle('is-stuck', y > 24);
    if (story) {
      const r = story.getBoundingClientRect();
      const inStory = r.top < vh * 0.5 && r.bottom > vh * 0.5;
      if (rail) rail.classList.toggle('is-on', inStory);
      swarm.setDim(r.bottom < vh * 0.45 ? 0.3 : 1);

      // The chapter under the middle of the screen sets the formation.
      let active = null;
      if (inStory) {
        for (const ch of chapters) {
          const c = ch.getBoundingClientRect();
          if (c.top < vh * 0.62 && c.bottom > vh * 0.38) { active = ch; break; }
        }
      }
      chapters.forEach((ch) => ch.classList.toggle('is-active', ch === active));
      $$('li', rail || document.createElement('ol')).forEach((li, i) => li.classList.toggle('is-current', chapters[i] === active));
      swarm.setShape(active ? active.dataset.shape : 'free');
    }
  }
  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { ticking = false; onScroll(); });
  }, { passive: true });
  window.addEventListener('resize', onScroll);
  onScroll();

  /* ─────────────────────────── Reveal on scroll ─────────────────────────── */

  const revealTargets = $$('.story-intro > *, .section-head > *, .paper, .path-list li, .news-list li, .path-label, .map-card, .footer > *');
  if ('IntersectionObserver' in window) {
    const seen = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in', 'is-seen'); seen.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
    revealTargets.forEach((el) => { el.classList.add('reveal'); seen.observe(el); });
    chapters.forEach((ch) => seen.observe(ch));

    const current = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        const link = $(`.nav-links a[data-nav="${e.target.id}"]`);
        if (link) link.classList.toggle('is-current', e.isIntersecting);
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    $$('main > section[id]').forEach((s) => current.observe(s));
  } else {
    chapters.forEach((ch) => ch.classList.add('is-seen'));
  }

  /* ─────────────────────────── Papers ─────────────────────────── */

  const papers = $$('.paper');
  const chips = $$('.chip');
  const empty = $('#papers-empty');

  function applyFilter(tag) {
    let shown = 0;
    papers.forEach((p) => {
      const on = tag === 'all' || p.dataset.tags.split(' ').includes(tag);
      p.hidden = !on;
      if (on) { shown++; p.classList.add('is-in'); }
    });
    chips.forEach((c) => { const on = c.dataset.filter === tag; c.classList.toggle('is-on', on); c.setAttribute('aria-pressed', String(on)); });
    if (empty) empty.hidden = shown > 0;
  }
  chips.forEach((c) => c.addEventListener('click', () => applyFilter(c.dataset.filter)));

  papers.forEach((p) => {
    p.addEventListener('pointermove', (e) => {
      const r = p.getBoundingClientRect();
      p.style.setProperty('--mx', `${e.clientX - r.left}px`);
      p.style.setProperty('--my', `${e.clientY - r.top}px`);
    }, { passive: true });
  });

  // Story chips jump to their paper and mark it for a moment.
  $$('[data-jump]').forEach((a) => a.addEventListener('click', () => {
    applyFilter('all');
    const target = document.getElementById(`paper-${a.dataset.jump}`);
    if (!target) return;
    target.classList.add('is-in', 'is-target');
    setTimeout(() => target.classList.remove('is-target'), 2600);
  }));

  // Figure lightbox.
  const zoom = $('#zoom');
  const zoomImg = $('#zoom-img');
  if (zoom && zoom.showModal) {
    $$('[data-zoom]').forEach((b) => b.addEventListener('click', () => {
      zoomImg.src = b.dataset.zoom;
      zoomImg.alt = $('img', b).alt;
      zoom.showModal();
    }));
    zoom.addEventListener('click', (e) => { if (e.target === zoom) zoom.close(); });
  }
})();
