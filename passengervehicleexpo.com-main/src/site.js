const { all } = require('./db');
const { img } = require('./cloud');

let cache = null;
let cacheAt = 0;
const TTL = 30 * 1000;

async function settings() {
  if (cache && Date.now() - cacheAt < TTL) return cache;
  const rows = await all('SELECT key, value FROM settings');
  cache = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  cacheAt = Date.now();
  return cache;
}
function invalidate() { cache = null; }

const items = (collection, { includeInactive = false } = {}) =>
  all(`SELECT * FROM items WHERE collection=$1 ${includeInactive ? '' : 'AND active'} ORDER BY sort, id`, [collection]);

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Asset version for cache-busting CSS/JS links: the deployed commit on Vercel, start time locally.
const ASSET_V = (process.env.VERCEL_GIT_COMMIT_SHA || String(Date.now())).slice(0, 8);
const helpers = {
  v: ASSET_V,
  img,
  icon: require('./icons').icon,
  esc,
  /** escape text and turn blank-line paragraphs / newlines into HTML */
  para: (t) => String(t || '').split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join(''),
  lines: (t) => String(t || '').split('\n').map((x) => x.trim()).filter(Boolean),
  tel: (p) => 'tel:' + String(p || '').replace(/[^+\d]/g, ''),
  date: (d) => new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }),
  bytes: (n) => (!n ? '' : n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.round(n / 1024) + ' KB'),
  isPdf: (u) => /\.pdf($|\?)/i.test(u || ''),
  on: (v) => v === 'true' || v === true,
};

module.exports = { settings, invalidate, items, helpers };
