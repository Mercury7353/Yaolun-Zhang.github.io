/* Visitors section.
   1. The dotted live map shows the current visitor where they are reading from.
      That lookup happens once per page view and is not stored anywhere.
   2. If a visitor-record widget is configured (visitors.mapmyvisitors_id in
      _config.yml), it is loaded here. */
(() => {
  'use strict';

  /* ───────── The visitor record (third-party widget) ─────────
     Loaded on every page view so each visit is counted, without blocking the page.
     The widget script finds its own tag by id and inserts the map after it. If it
     adds nothing, fall back to the image version of the widget when there is one,
     otherwise hide the box. */
  (() => {
    const box = document.getElementById('tracker');
    if (!box || !box.dataset.widget) return;
    let settled = false;
    const useImage = () => {
      if (settled) return;
      settled = true;
      if (!box.dataset.image) { box.hidden = true; return; }
      const img = new Image();
      img.alt = 'Map of all visitors';
      img.onerror = () => { box.hidden = true; };
      img.src = box.dataset.image;
      box.append(img);
    };
    const check = () => {
      if (settled) return;
      if (box.querySelector('img, canvas, svg, iframe, a')) settled = true; else useImage();
    };
    const script = document.createElement('script');
    script.id = box.dataset.scriptId;
    script.src = box.dataset.widget;
    script.onload = () => setTimeout(check, 4000);
    script.onerror = useImage;
    box.append(script);
  })();

  /* ───────── The live map ───────── */

  const cfg = window.YZ_VISITORS || {};
  const land = window.YZ_LAND;
  const canvas = document.getElementById('map');
  if (!canvas || !canvas.getContext || !land) return;

  const ctx = canvas.getContext('2d');
  const youEl = document.getElementById('map-you');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const home = cfg.home || { lat: 44.56, lng: -123.26, label: 'Corvallis, Oregon' };

  let you = null;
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
    for (let row = 0; row < land.rows; row++) {
      for (let col = 0; col < land.cols; col++) {
        if (!isLand(row * land.cols + col)) continue;
        const x = (col + 0.5) * sx, y = (row + 0.5) * sy;
        c.moveTo(x + rad, y);
        c.arc(x, y, rad, 0, Math.PI * 2);
      }
    }
    c.fill();
    draw(performance.now());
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

  function draw(t) {
    if (!landLayer) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(landLayer, 0, 0, W, H);

    const hx = px(home.lng), hy = py(home.lat);

    if (you) {
      const x = px(you.lng), y = py(you.lat), far = Math.hypot(x - hx, y - hy) > 14;
      if (far) {
        // The arc from the reader to home, with a pulse travelling along it.
        const cx = (x + hx) / 2, cy = (y + hy) / 2 - Math.min(Math.hypot(hx - x, hy - y) * 0.28, H * 0.3);
        ctx.strokeStyle = 'rgba(244, 243, 234, 0.32)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(cx, cy, hx, hy); ctx.stroke();
        if (!reduceMotion) {
          const u = (t * 0.00028) % 1, a = 1 - u;
          ctx.fillStyle = `rgba(215, 255, 47, ${Math.sin(u * Math.PI)})`;
          ctx.beginPath();
          ctx.arc(a * a * x + 2 * a * u * cx + u * u * hx, a * a * y + 2 * a * u * cy + u * u * hy, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      const u = reduceMotion ? 0.4 : (t * 0.0007) % 1;
      ctx.strokeStyle = `rgba(215, 255, 47, ${1 - u})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(x, y, 4 + u * 16, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgb(215, 255, 47)';
      ctx.beginPath(); ctx.arc(x, y, 3.4, 0, Math.PI * 2); ctx.fill();
      if (Math.hypot(x - hx, y - hy) > 40) label('You', x, y, 'rgb(215, 255, 47)');
    }

    ctx.strokeStyle = 'rgb(244, 243, 234)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(hx, hy, 5.5, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgb(244, 243, 234)';
    ctx.beginPath(); ctx.arc(hx, hy, 2, 0, Math.PI * 2); ctx.fill();
    label(home.label, hx, hy, 'rgb(244, 243, 234)');
  }

  function loop(t) {
    raf = 0;
    if (!visible) return;
    draw(t);
    if (!reduceMotion && you) raf = requestAnimationFrame(loop);
  }
  const wake = () => { if (!raf && visible) raf = requestAnimationFrame(loop); };

  /* ───────── Where is this reader? ───────── */

  function distanceKm(a, b) {
    const rad = Math.PI / 180, dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
    return 6371 * 2 * Math.asin(Math.sqrt(h));
  }

  function countryName(cc) {
    if (!/^[A-Z]{2}$/.test(cc || '')) return '';
    try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(cc) || cc; } catch (e) { return cc; }
  }

  async function locate() {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch('https://get.geojs.io/v1/ip/geo.json', { signal: ctrl.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const geo = await res.json();
      const lat = parseFloat(geo.latitude), lng = parseFloat(geo.longitude);
      if (!(lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180)) throw new Error('no position');
      const city = typeof geo.city === 'string' ? geo.city : typeof geo.region === 'string' ? geo.region : '';
      you = { lat, lng, name: [city.slice(0, 48), countryName(geo.country_code)].filter(Boolean).join(', ') };
    } catch (e) {
      you = null; // Offline, blocked or timed out: the map still draws.
    } finally {
      clearTimeout(timer);
    }

    youEl.textContent = '';
    if (you) {
      const km = Math.round(distanceKm(you, home) / 10) * 10;
      const b = document.createElement('b');
      b.textContent = you.name || 'somewhere on this map';
      youEl.append('You are reading from ', b, km < 30 ? ', right here in town.' : `, ${km.toLocaleString('en-US')} km from ${home.label.split(',')[0]}.`);
    } else {
      youEl.textContent = 'You are somewhere on this map.';
    }
    draw(performance.now());
    wake();
  }

  let started = false;
  const begin = () => { if (started) return; started = true; locate(); };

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
