/**
 * Visitor map backend for the homepage (Cloudflare Worker + one KV namespace).
 *
 *   POST /hit    count this visit, then return the map data
 *   GET  /stats  return the map data only
 *
 * What is stored: one KV entry with a visit total and, per city-level location
 * (coordinates rounded to 0.1 degree), a count, country code and city name.
 * No IP addresses, cookies or user agents are stored. To stop reload spam, a
 * salted hash of the IP is kept in the edge cache for one hour and then expires.
 *
 * Bindings:  VISITS            KV namespace (required)
 *            ALLOWED_ORIGINS   comma-separated origins allowed to call this
 *                              (optional, defaults to the GitHub Pages origin)
 */

const DEFAULT_ORIGINS = 'https://mercury7353.github.io';
const KEY = 'agg';
const MAX_PLACES = 1500;
const BOTS = /bot|crawl|spider|slurp|preview|headless|lighthouse|monitor|curl|wget|python|scrapy/i;

const round1 = (v) => Math.round(Number(v) * 10) / 10;

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGINS || DEFAULT_ORIGINS).split(',').map((s) => s.trim()).filter(Boolean);
    const originOk = allowed.includes(origin);
    const cors = {
      'Access-Control-Allow-Origin': originOk ? origin : allowed[0],
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin',
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const path = new URL(request.url).pathname.replace(/\/+$/, '');
    const isHit = request.method === 'POST' && path.endsWith('/hit');
    const isStats = request.method === 'GET' && (path.endsWith('/stats') || path === '');
    if (!isHit && !isStats) return json({ error: 'not found' }, 404, cors);

    const cf = request.cf || {};
    const lat = Number(cf.latitude), lng = Number(cf.longitude);
    const located = Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0);
    const you = located
      ? [round1(lat), round1(lng), String(cf.country || '').slice(0, 2).toUpperCase(), String(cf.city || '').slice(0, 48)]
      : null;

    const data = (await env.VISITS.get(KEY, 'json')) || { total: 0, places: {} };

    if (isHit && you && originOk && !BOTS.test(request.headers.get('User-Agent') || '') && (await firstThisHour(request, ctx))) {
      data.total += 1;
      const id = `${you[0]},${you[1]}`;
      const entry = data.places[id] || [0, you[2], you[3], 0];
      entry[0] += 1;
      entry[3] = Date.now();
      if (!entry[2] && you[3]) entry[2] = you[3];
      data.places[id] = entry;
      prune(data);
      await env.VISITS.put(KEY, JSON.stringify(data));
    }

    const places = Object.entries(data.places).map(([id, e]) => {
      const [la, lo] = id.split(',').map(Number);
      return [la, lo, e[0], e[1], e[2]];
    });
    return json({ total: data.total, places, you }, 200, cors);
  },
};

function json(body, status, headers) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

// Keep the entry small: when it grows past the cap, drop the quietest, oldest places.
function prune(data) {
  const ids = Object.keys(data.places);
  if (ids.length <= MAX_PLACES) return;
  ids.sort((a, b) => data.places[a][0] - data.places[b][0] || data.places[a][3] - data.places[b][3]);
  ids.slice(0, ids.length - MAX_PLACES).forEach((id) => delete data.places[id]);
}

// One counted visit per IP per hour, remembered only in the edge cache.
async function firstThisHour(request, ctx) {
  const ip = request.headers.get('CF-Connecting-IP');
  if (!ip || typeof caches === 'undefined' || !caches.default) return true;
  const day = new Date().toISOString().slice(0, 10);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${day}|${ip}`));
  const hash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  const marker = new Request(`https://visitor-map.invalid/seen/${hash}`);
  if (await caches.default.match(marker)) return false;
  ctx.waitUntil(caches.default.put(marker, new Response('1', { headers: { 'Cache-Control': 'max-age=3600' } })));
  return true;
}
