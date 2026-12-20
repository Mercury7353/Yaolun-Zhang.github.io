/* Visitor map: a dotted world map with one glowing point per visitor location.
   Data comes from the small Worker in /visitor-map (set `visitors.endpoint` in
   _config.yml). Without it, the map only shows the current visitor to themselves. */
(() => {
  'use strict';

  const cfg = window.YZ_VISITORS || {};
  const land = window.YZ_LAND;
  const canvas = document.getElementById('map');
  if (!canvas || !canvas.getContext || !land) return;

  const ctx = canvas.getContext('2d');
  const tip = document.getElementById('map-tip');
  const youEl = document.getElementById('map-you');
  const statsEl = document.getElementById('map-stats');
  const topEl = document.getElementById('map-top');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const home = cfg.home || { lat: 44.56, lng: -123.26, label: 'Corvallis, Oregon' };
  const state = { places: [], you: null, total: 0 };
  let W = 0, H = 0, dpr = 1, landLayer = null, visible = false, raf = 0;

  const bits = Uint8Array.from(atob(land.bits), (c) => c.charCodeAt(0));
  const isLand = (i) => (bits[i >> 3] >> (i & 7)) & 1;

  const px = (lng) => ((lng + 180) / 360) * W;
  const py = (lat) => ((land.latTop - lat) / (land.latTop - land.latBot)) * H;

  function resize() {
    const r = canvas.getBoundingClientRect();
    if (!r.width) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);

    // The land never changes, so draw it once.
    landLayer = document.createElement('canvas');
    landLayer.width = canvas.width; landLayer.height = canvas.height;
    const c = landLayer.getContext('2d');
    c.scale(dpr, dpr);
    const sx = W / land.cols, sy = H / land.rows, rad = Math.max(0.6, Math.min(sx, sy) * 0.33);
    c.fillStyle = 'rgba(96, 134, 255, 0.62)';
    c.beginPath();
    for (let r2 = 0; r2 < land.rows; r2++) {
      for (let q = 0; q < land.cols; q++) {
        if (!isLand(r2 * land.cols + q)) continue;
        const x = (q + 0.5) * sx, y = (r2 + 0.5) * sy;
        c.moveTo(x + rad, y);
        c.arc(x, y, rad, 0, Math.PI * 2);
      }
    }
    c.fill();
    draw(performance.now());
  }

  function arc(x1, y1, x2, y2) {
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, d = Math.hypot(x2 - x1, y2 - y1);
    return { cx: mx, cy: my - Math.min(d * 0.28, H * 0.3) };
  }

  function draw(t) {
    if (!landLayer) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(landLayer, 0, 0, W, H);

    const hx = px(home.lng), hy = py(home.lat);

    // Arcs from the busiest places back to home.
    const routes = state.places.slice(0, 14).concat(state.you ? [state.you] : []);
    ctx.lineWidth = 1;
    routes.forEach((p, i) => {
      const x = px(p.lng), y = py(p.lat);
      if (Math.hypot(x - hx, y - hy) < 12) return;
      const { cx, cy } = arc(x, y, hx, hy);
      ctx.strokeStyle = 'rgba(244, 243, 234, 0.3)';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(cx, cy, hx, hy); ctx.stroke();
      if (reduceMotion) return;
      // A pulse travelling along the arc.
      const u = ((t * 0.00022 + i * 0.37) % 1);
      const a = 1 - u, bx = a * a * x + 2 * a * u * cx + u * u * hx, by = a * a * y + 2 * a * u * cy + u * u * hy;
      ctx.fillStyle = `rgba(215, 255, 47, ${0.9 * Math.sin(u * Math.PI)})`;
      ctx.beginPath(); ctx.arc(bx, by, 1.7, 0, Math.PI * 2); ctx.fill();
    });

    // Visitor places.
    state.places.forEach((p) => {
      const x = px(p.lng), y = py(p.lat), r = 1.8 + Math.min(Math.log2(p.n + 1) * 1.15, 7);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.2);
      g.addColorStop(0, 'rgba(215, 255, 47, 0.5)');
      g.addColorStop(1, 'rgba(215, 255, 47, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r * 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgb(215, 255, 47)';
      ctx.beginPath(); ctx.arc(x, y, r * 0.62, 0, Math.PI * 2); ctx.fill();
    });

    // Home.
    ctx.strokeStyle = 'rgb(244, 243, 234)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(hx, hy, 5.5, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgb(244, 243, 234)';
    ctx.beginPath(); ctx.arc(hx, hy, 2, 0, Math.PI * 2); ctx.fill();
    label(home.label, hx, hy, 'rgb(244, 243, 234)');

    // You.
    if (state.you) {
      const x = px(state.you.lng), y = py(state.you.lat);
      const u = reduceMotion ? 0.4 : (t * 0.0007) % 1;
      ctx.strokeStyle = `rgba(215, 255, 47, ${1 - u})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(x, y, 4 + u * 16, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgb(215, 255, 47)';
      ctx.beginPath(); ctx.arc(x, y, 3.4, 0, Math.PI * 2); ctx.fill();
      if (Math.hypot(x - hx, y - hy) > 40) label('You', x, y, 'rgb(215, 255, 47)');
    }
  }

  function label(text, x, y, color) {
    ctx.font = '500 10px "Geist Mono", ui-monospace, monospace';
    ctx.textBaseline = 'middle';
    const w = ctx.measureText(text.toUpperCase()).width;
    const right = x + 12 + w < W - 4;
    ctx.textAlign = right ? 'left' : 'right';
    ctx.fillStyle = color;
    ctx.fillText(text.toUpperCase(), right ? x + 11 : x - 11, y + 0.5);
  }

  function loop(t) {
    raf = 0;
    if (!visible) return;
    draw(t);
    if (!reduceMotion) raf = requestAnimationFrame(loop);
  }
  function wake() { if (!raf && visible) raf = requestAnimationFrame(loop); }

  /* ───────── Data ───────── */

  const num = (v, lo, hi) => (typeof v === 'number' && isFinite(v) && v >= lo && v <= hi ? v : null);
  const text = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max) : '');
  const code = (v) => (typeof v === 'string' && /^[A-Z]{2}$/.test(v) ? v : '');

  function place(raw) {
    if (!Array.isArray(raw)) return null;
    const lat = num(raw[0], -90, 90), lng = num(raw[1], -180, 180);
    if (lat === null || lng === null) return null;
    return { lat, lng, n: Math.floor(num(raw[2], 1, 1e9) || 1), cc: code(raw[3]), city: text(raw[4], 48) };
  }

  let regionNames = null;
  try { regionNames = new Intl.DisplayNames(['en'], { type: 'region' }); } catch (e) { /* older browsers */ }
  const countryName = (cc) => { try { return (cc && regionNames && regionNames.of(cc)) || cc; } catch (e) { return cc; } };
  const placeName = (p) => [p.city, countryName(p.cc)].filter(Boolean).join(', ');

  function distanceKm(a, b) {
    const rad = Math.PI / 180, dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
    return 6371 * 2 * Math.asin(Math.sqrt(h));
  }

  function render() {
    const you = state.you;
    youEl.textContent = '';
    if (you) {
      const km = Math.round(distanceKm(you, home) / 10) * 10;
      const name = placeName(you);
      const b = document.createElement('b');
      b.textContent = name || 'somewhere on this map';
      youEl.append('You are reading from ', b, km < 30 ? ', right here in town.' : `, ${km.toLocaleString('en-US')} km from ${home.label.split(',')[0]}.`);
    } else {
      youEl.textContent = 'Readers show up here as points of light.';
    }

    if (state.total > 0) {
      const byCountry = new Map();
      state.places.forEach((p) => byCountry.set(p.cc || '??', (byCountry.get(p.cc || '??') || 0) + p.n));
      document.getElementById('stat-total').textContent = state.total.toLocaleString('en-US');
      document.getElementById('stat-countries').textContent = String(byCountry.size);
      document.getElementById('stat-places').textContent = state.places.length.toLocaleString('en-US');
      statsEl.hidden = false;

      topEl.textContent = '';
      Array.from(byCountry.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6).forEach(([cc, n]) => {
        const li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('span');
        a.textContent = cc === '??' ? 'Unknown' : countryName(cc);
        b.textContent = n.toLocaleString('en-US');
        li.append(a, b);
        topEl.append(li);
      });
      topEl.hidden = false;
    }
    draw(performance.now());
    wake();
  }

  async function getJSON(url, options) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(url, Object.assign({ signal: ctrl.signal }, options));
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally { clearTimeout(timer); }
  }

  async function load() {
    try {
      if (cfg.endpoint) {
        const base = String(cfg.endpoint).replace(/\/+$/, '');
        const today = new Date().toISOString().slice(0, 10);
        let fresh = true;
        try { fresh = localStorage.getItem('yz-visit') !== today; } catch (e) { /* private mode */ }
        const data = await getJSON(base + (fresh ? '/hit' : '/stats'), { method: fresh ? 'POST' : 'GET' });
        if (fresh) { try { localStorage.setItem('yz-visit', today); } catch (e) { /* ignore */ } }
        state.places = (Array.isArray(data.places) ? data.places : []).map(place).filter(Boolean).sort((a, b) => b.n - a.n).slice(0, 2000);
        state.total = Math.floor(num(data.total, 0, 1e12) || 0);
        state.you = place(data.you ? [data.you[0], data.you[1], 1, data.you[2], data.you[3]] : null);
      } else {
        // No tracker yet: place the current visitor only. Nothing is stored.
        const geo = await getJSON('https://get.geojs.io/v1/ip/geo.json');
        state.you = place([parseFloat(geo.latitude), parseFloat(geo.longitude), 1, geo.country_code, geo.city || geo.region || '']);
      }
    } catch (e) {
      /* Offline, blocked or timed out: the map still draws without data. */
    }
    render();
  }

  /* ───────── Hover ───────── */

  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    let best = null, bestD = 16;
    state.places.forEach((p) => {
      const d = Math.hypot(px(p.lng) - x, py(p.lat) - y);
      if (d < bestD) { bestD = d; best = p; }
    });
    if (!best) { tip.hidden = true; return; }
    tip.textContent = `${placeName(best) || 'Unknown place'} · ${best.n.toLocaleString('en-US')} ${best.n === 1 ? 'visit' : 'visits'}`;
    tip.style.left = `${canvas.offsetLeft + px(best.lng)}px`;
    tip.style.top = `${canvas.offsetTop + py(best.lat)}px`;
    tip.hidden = false;
  });
  canvas.addEventListener('pointerleave', () => { tip.hidden = true; });

  /* ───────── Lifecycle ───────── */

  let started = false;
  const begin = () => { if (started) return; started = true; load(); };

  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
      if (visible) { begin(); wake(); }
    }, { rootMargin: '200px 0px' }).observe(canvas);
  } else {
    visible = true; begin();
  }
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas); else window.addEventListener('resize', resize);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => draw(performance.now()));
  resize();
})();
