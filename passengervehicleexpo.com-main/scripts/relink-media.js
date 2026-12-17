/* After seeding a fresh database, point local file URLs (/legacy/..., /seed/...) back at the
 * copies already uploaded to Cloudinary by an earlier migrate-media run, instead of uploading
 * them again. Matches on Cloudinary folder + file base name. Anything not found is left for
 * `npm run migrate:media`. Re-runnable. */
require('dotenv').config({ quiet: true });
const path = require('path');
const { pool, q, all } = require('../src/db');
const { cloudinary, configured, FOLDER } = require('../src/cloud');

const baseOf = (url) => {
  const f = decodeURIComponent(url.split('/').pop());
  return path.basename(f, path.extname(f)).replace(/[^a-z0-9_-]+/gi, '-').slice(0, 60) || 'file';
};
const isLocal = (u) => u && (u.startsWith('/legacy/') || u.startsWith('/seed/'));

async function listAll(resource_type) {
  const out = [];
  let next_cursor;
  do {
    const r = await cloudinary.api.resources({ type: 'upload', resource_type, prefix: `${FOLDER}/`, max_results: 500, next_cursor });
    out.push(...r.resources);
    next_cursor = r.next_cursor;
  } while (next_cursor);
  return out;
}

async function main() {
  if (!configured) throw new Error('Cloudinary is not configured in .env');
  const map = new Map(); // "<folder>|<base>" -> resource (oldest upload wins)
  for (const rt of ['image', 'raw']) {
    const list = await listAll(rt);
    console.log(`${rt}: ${list.length} files on Cloudinary`);
    for (const r of list) {
      const id = r.public_id.replace(/\.pdf$/i, '');
      const folder = id.slice(0, id.lastIndexOf('/'));
      const base = id.slice(id.lastIndexOf('/') + 1).replace(/-\d{13}$/, '');
      const k = `${folder}|${base}`;
      const prev = map.get(k);
      if (!prev || r.created_at < prev.created_at) map.set(k, { ...r, resource_type: rt });
    }
  }
  const find = (url, sub) => map.get(`${FOLDER}/${sub}|${baseOf(url)}`);
  let hit = 0, miss = 0;
  const done = (r) => (r ? hit++ : miss++, r);

  for (const s of await all("SELECT key, value FROM settings WHERE type='image'")) {
    if (!isLocal(s.value)) continue;
    const r = done(find(s.value, 'site'));
    if (r) await q('UPDATE settings SET value=$1, public_id=$2 WHERE key=$3', [r.secure_url, r.public_id, s.key]);
  }
  for (const it of await all("SELECT id, image_url, collection FROM items WHERE image_url LIKE '/%'")) {
    if (!isLocal(it.image_url)) continue;
    const r = done(find(it.image_url, it.collection));
    if (r) await q('UPDATE items SET image_url=$1, public_id=$2 WHERE id=$3', [r.secure_url, r.public_id, it.id]);
  }
  for (const d of await all("SELECT id, url FROM documents WHERE url LIKE '/%'")) {
    if (!isLocal(d.url)) continue;
    const r = done(find(d.url, 'documents'));
    if (r) await q('UPDATE documents SET url=$1, public_id=$2, resource_type=$3, bytes=$4 WHERE id=$5', [r.secure_url, r.public_id, r.resource_type, r.bytes, d.id]);
  }
  for (const im of await all("SELECT i.id, i.url, a.slug FROM images i JOIN albums a ON a.id=i.album_id WHERE i.url LIKE '/%'")) {
    if (!isLocal(im.url)) continue;
    const r = done(find(im.url, `gallery/${im.slug}`));
    if (r) await q('UPDATE images SET url=$1, public_id=$2 WHERE id=$3', [r.secure_url, r.public_id, im.id]);
  }
  console.log(`Relinked ${hit}, not found ${miss}`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => pool.end());
