/* Uploads every locally-hosted file referenced in the database (/legacy/... and /seed/...)
 * to Cloudinary and rewrites the URLs. Re-runnable: only rows still pointing at local
 * files are processed. Files over 10 MB stay local (Cloudinary free-plan limit). */
require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const { pool, q, all } = require('../src/db');
const { upload, configured } = require('../src/cloud');

const ROOT = path.join(__dirname, '..');
const toFile = (url) => {
  if (url.startsWith('/legacy/')) return path.join(ROOT, 'original_site', decodeURIComponent(url.slice(8)));
  if (url.startsWith('/seed/')) return path.join(ROOT, 'public', 'seed', decodeURIComponent(url.slice(6)));
  return null;
};
const isLocal = (u) => u && (u.startsWith('/legacy/') || u.startsWith('/seed/'));
let ok = 0, skipped = 0, failed = 0;

async function send(url, subfolder) {
  const file = toFile(url);
  if (!file || !fs.existsSync(file)) { failed++; console.warn('missing', url); return null; }
  const buf = fs.readFileSync(file);
  if (buf.length > 10 * 1024 * 1024) { skipped++; console.warn('too large for Cloudinary, kept local:', url); return null; }
  const r = await upload(buf, { originalName: path.basename(file), subfolder });
  if (r.resource_type === 'local') { failed++; return null; }
  ok++;
  return r;
}

async function pmap(list, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < list.length) { const x = list[i++]; await fn(x); } }));
}

async function main() {
  if (!configured) throw new Error('Cloudinary is not configured in .env');

  for (const s of await all("SELECT key, value FROM settings WHERE type='image'")) {
    if (!isLocal(s.value)) continue;
    const r = await send(s.value, 'site');
    if (r) await q('UPDATE settings SET value=$1, public_id=$2, updated_at=now() WHERE key=$3', [r.url, r.public_id, s.key]);
  }
  console.log('settings done');

  for (const it of await all("SELECT id, image_url, collection FROM items WHERE image_url LIKE '/%'")) {
    if (!isLocal(it.image_url)) continue;
    const r = await send(it.image_url, it.collection);
    if (r) await q('UPDATE items SET image_url=$1, public_id=$2 WHERE id=$3', [r.url, r.public_id, it.id]);
  }
  console.log('items done');

  for (const d of await all("SELECT id, url FROM documents WHERE url LIKE '/%'")) {
    if (!isLocal(d.url)) continue;
    const r = await send(d.url, 'documents');
    if (r) await q('UPDATE documents SET url=$1, public_id=$2, resource_type=$3, bytes=$4 WHERE id=$5', [r.url, r.public_id, r.resource_type, r.bytes, d.id]);
  }
  console.log('documents done');

  const imgs = await all("SELECT i.id, i.url, a.slug FROM images i JOIN albums a ON a.id=i.album_id WHERE i.url LIKE '/%' ORDER BY i.id");
  console.log(`gallery images to upload: ${imgs.length}`);
  let n = 0;
  await pmap(imgs, 6, async (im) => {
    try {
      const r = await send(im.url, `gallery/${im.slug}`);
      if (r) await q('UPDATE images SET url=$1, public_id=$2 WHERE id=$3', [r.url, r.public_id, im.id]);
    } catch (e) { failed++; console.error('fail', im.url, e.message); }
    if (++n % 25 === 0) console.log(`  ${n}/${imgs.length}`);
  });
  console.log(`Finished. uploaded=${ok} kept-local=${skipped} failed=${failed}`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => pool.end());
