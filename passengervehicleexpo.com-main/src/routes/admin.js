const express = require('express');
const crypto = require('crypto');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const { q, one, all } = require('../db');
const site = require('../site');
const cloud = require('../cloud');
const { FORMS } = require('../forms');

const router = express.Router();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const uploader = multer({ storage: multer.memoryStorage(), limits: { fileSize: 40 * 1024 * 1024, files: 60 } });
const imageOnly = (f) => /^image\//.test(f.mimetype);

const COLLECTIONS = {
  stats: { label: 'Home statistics', fields: ['title', 'body'], hint: 'Title = the number (e.g. 1,00,000+), Body = label' },
  visitor_profile: { label: 'Visitor profile', fields: ['title', 'body'], hint: 'Title = count, Body = visitor type' },
  sectors: { label: 'Exhibitor profile / sectors', fields: ['title', 'subtitle', 'body'], hint: 'Subtitle = icon (bus, van, car, bolt, wrench, shield, cap). Body = one entry per line' },
  benefits: { label: 'Benefits of attending', fields: ['title'] },
  marketing: { label: 'Marketing campaign', fields: ['title'] },
  press: { label: 'Press releases', fields: ['title', 'body', 'image', 'link'] },
  partners: { label: 'Partners & organisers', fields: ['title', 'subtitle', 'image', 'link'], hint: 'Subtitle = role, e.g. "Organised by", "Supported by"' },
  award_categories: { label: 'Award categories', fields: ['title'] },
  visitor_categories: { label: 'Visitor categories', fields: ['title'] },
};
const STATUSES = ['new', 'contacted', 'confirmed', 'rejected'];

// ------------------------------------------------------------------ auth + csrf
function csrfToken(req) {
  if (!req.session.csrf) req.session.csrf = crypto.randomBytes(24).toString('hex');
  return req.session.csrf;
}
function checkCsrf(req, res, next) {
  const t = (req.body && req.body._csrf) || req.get('x-csrf-token');
  if (!t || t !== req.session.csrf) return res.status(403).send('Invalid or expired form token. Go back, refresh and try again.');
  next();
}
const flash = (req, text, type = 'ok') => { req.session.flash = { type, text }; };

router.use((req, res, next) => {
  res.locals.csrf = csrfToken(req);
  res.locals.path = req.path; // relative to /admin
  res.locals.COLLECTIONS = COLLECTIONS;
  res.locals.FORMS = FORMS;
  res.locals.cloudOn = cloud.configured;
  next();
});

const attempts = new Map();
router.get('/login', (req, res) => (req.session.admin ? res.redirect('/admin') : res.render('admin/login', { title: 'Admin login', error: null })));
router.post('/login', checkCsrf, wrap(async (req, res) => {
  const key = req.ip;
  const a = (attempts.get(key) || []).filter((t) => Date.now() - t < 15 * 60 * 1000);
  if (a.length >= 10) return res.status(429).render('admin/login', { title: 'Admin login', error: 'Too many attempts. Try again in 15 minutes.' });
  const user = await one('SELECT * FROM admin_users WHERE email=$1', [String(req.body.email || '').toLowerCase().trim()]);
  if (!user || !(await bcrypt.compare(String(req.body.password || ''), user.password_hash))) {
    a.push(Date.now()); attempts.set(key, a);
    return res.status(401).render('admin/login', { title: 'Admin login', error: 'Incorrect email or password.' });
  }
  attempts.delete(key);
  req.session.regenerate((err) => {
    if (err) throw err;
    req.session.admin = { id: user.id, email: user.email, name: user.name };
    res.redirect('/admin');
  });
}));
router.post('/logout', checkCsrf, (req, res) => req.session.destroy(() => res.redirect('/admin/login')));

router.use((req, res, next) => (req.session.admin ? next() : res.redirect('/admin/login')));
router.use((req, res, next) => (req.method === 'POST' && !req.is('multipart/form-data') ? checkCsrf(req, res, next) : next()));
const multipart = (field, max = 1) => [max > 1 ? uploader.array(field, max) : uploader.single(field), checkCsrf];

// ------------------------------------------------------------------ uploads
// The browser uploads straight to Cloudinary with a signature from here (hosts like Vercel cap
// request bodies at 4.5 MB), then posts the resulting URLs as "<field>__cloud" JSON.
// If JavaScript or Cloudinary is unavailable, the normal multipart upload is used instead.
router.post('/upload-sign', (req, res) => {
  if (!cloud.configured) return res.status(503).json({ error: 'Cloudinary is not configured' });
  const sub = String((req.body && req.body.folder) || 'misc').toLowerCase().replace(/[^a-z0-9/_-]+/g, '-').replace(/\.\.+/g, '').slice(0, 80) || 'misc';
  const params = { timestamp: Math.round(Date.now() / 1000), folder: `${cloud.FOLDER}/${sub}`, use_filename: true, unique_filename: true };
  const signature = cloud.cloudinary.utils.api_sign_request(params, process.env.CLOUDINARY_API_SECRET);
  res.json({ ...params, signature, api_key: process.env.CLOUDINARY_API_KEY, cloud_name: process.env.CLOUDINARY_CLOUD_NAME });
});
const CLOUD_PREFIX = `https://res.cloudinary.com/${process.env.CLOUDINARY_CLOUD_NAME}/`;
/** Uploaded files for a form field, as [{url, public_id, resource_type, bytes, name, isImage}]. */
async function filesFor(req, field, subfolder, { imagesOnly = false } = {}) {
  const direct = req.body && req.body[`${field}__cloud`];
  if (direct) {
    let list; try { list = JSON.parse(direct); } catch { list = []; }
    return (Array.isArray(list) ? list : [])
      .filter((f) => f && typeof f.url === 'string' && f.url.startsWith(CLOUD_PREFIX))
      .map((f) => ({ url: f.url, public_id: String(f.public_id || '') || null, resource_type: f.resource_type === 'raw' ? 'raw' : 'image', bytes: Number(f.bytes) || 0, name: String(f.name || '').slice(0, 300), isImage: f.resource_type === 'image' }))
      .filter((f) => !imagesOnly || f.isImage);
  }
  const files = (Array.isArray(req.files) ? req.files : []).filter((f) => f.fieldname === field);
  if (req.file && req.file.fieldname === field) files.push(req.file);
  const out = [];
  for (const f of files) {
    if (imagesOnly && !imageOnly(f)) continue;
    const up = await cloud.upload(f.buffer, { originalName: f.originalname, subfolder });
    out.push({ ...up, name: f.originalname, isImage: imageOnly(f) });
  }
  return out;
}

// ------------------------------------------------------------------ dashboard
router.get('/', wrap(async (req, res) => {
  const counts = Object.fromEntries((await all('SELECT type, count(*)::int n, count(*) FILTER (WHERE status=\'new\')::int fresh FROM registrations GROUP BY type')).map((r) => [r.type, r]));
  const recent = await all('SELECT * FROM registrations ORDER BY created_at DESC LIMIT 10');
  const stalls = await one(`SELECT count(*)::int total, count(*) FILTER (WHERE status='booked')::int booked,
    count(*) FILTER (WHERE status='reserved')::int reserved, coalesce(sum(area_sqm) FILTER (WHERE status='booked'),0)::int booked_sqm, sum(area_sqm)::int sqm FROM stalls`);
  const media = await one(`SELECT (SELECT count(*) FROM images)::int images, (SELECT count(*) FROM images WHERE url LIKE '%cloudinary%')::int cloud,
    (SELECT count(*) FROM albums)::int albums, (SELECT count(*) FROM documents)::int docs`);
  const daily = await all(`SELECT to_char(d, 'DD Mon') AS day, coalesce(n,0)::int n FROM generate_series(current_date - 13, current_date, '1 day') d
    LEFT JOIN (SELECT created_at::date dt, count(*) n FROM registrations GROUP BY 1) r ON r.dt = d ORDER BY d`);
  res.render('admin/dashboard', { title: 'Dashboard', counts, recent, stalls, media, daily });
}));

// ------------------------------------------------------------------ registrations
router.get('/registrations', wrap(async (req, res) => {
  const type = FORMS[req.query.type] ? req.query.type : 'visitor';
  const status = STATUSES.includes(req.query.status) ? req.query.status : '';
  const search = String(req.query.q || '').trim();
  const page = Math.max(1, Number(req.query.page) || 1);
  const where = ['type=$1']; const params = [type];
  if (status) { params.push(status); where.push(`status=$${params.length}`); }
  if (search) { params.push(`%${search}%`); where.push(`(name ILIKE $${params.length} OR email ILIKE $${params.length} OR mobile ILIKE $${params.length} OR company ILIKE $${params.length} OR ref_code ILIKE $${params.length} OR data::text ILIKE $${params.length})`); }
  const w = where.join(' AND ');
  const total = (await one(`SELECT count(*)::int n FROM registrations WHERE ${w}`, params)).n;
  const rows = await all(`SELECT * FROM registrations WHERE ${w} ORDER BY created_at DESC LIMIT 50 OFFSET ${(page - 1) * 50}`, params);
  const counts = Object.fromEntries((await all('SELECT type, count(*)::int n FROM registrations GROUP BY type')).map((r) => [r.type, r.n]));
  res.render('admin/registrations', { title: FORMS[type].label + 's', type, status, search, rows, total, page, counts, STATUSES });
}));

router.get('/registrations/export.csv', wrap(async (req, res) => {
  const type = FORMS[req.query.type] ? req.query.type : 'visitor';
  const rows = await all('SELECT * FROM registrations WHERE type=$1 ORDER BY created_at', [type]);
  const fields = FORMS[type].fields.map((f) => f.name);
  const head = ['ref_code', 'created_at', 'status', ...fields, 'admin_notes'];
  const cell = (v) => { const s = Array.isArray(v) ? v.join('; ') : String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const lines = [head.join(',')].concat(rows.map((r) => [r.ref_code, r.created_at.toISOString(), r.status, ...fields.map((f) => r.data[f]), r.admin_notes].map(cell).join(',')));
  res.set('Content-Type', 'text/csv; charset=utf-8').set('Content-Disposition', `attachment; filename="${type}-registrations-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send('﻿' + lines.join('\r\n'));
}));

router.get('/registrations/:id', wrap(async (req, res, next) => {
  const r = await one('SELECT * FROM registrations WHERE id=$1', [Number(req.params.id) || 0]);
  if (!r) return next();
  res.render('admin/registration', { title: r.ref_code || 'Registration', r, form: FORMS[r.type], STATUSES });
}));
router.post('/registrations/:id', wrap(async (req, res) => {
  const status = STATUSES.includes(req.body.status) ? req.body.status : 'new';
  await q('UPDATE registrations SET status=$1, admin_notes=$2 WHERE id=$3', [status, String(req.body.admin_notes || '').slice(0, 5000), Number(req.params.id)]);
  flash(req, 'Registration updated.');
  res.redirect(`/admin/registrations/${req.params.id}`);
}));
router.post('/registrations/:id/delete', wrap(async (req, res) => {
  const r = await one('DELETE FROM registrations WHERE id=$1 RETURNING type', [Number(req.params.id)]);
  flash(req, 'Registration deleted.');
  res.redirect(`/admin/registrations?type=${r ? r.type : 'visitor'}`);
}));

// ------------------------------------------------------------------ settings
router.get('/settings', wrap(async (req, res) => {
  const rows = await all('SELECT * FROM settings ORDER BY sort');
  const groups = [...new Set(rows.map((r) => r.grp))];
  const grp = groups.includes(req.query.group) ? req.query.group : groups[0];
  res.render('admin/settings', { title: 'Site content', groups, grp, rows: rows.filter((r) => r.grp === grp) });
}));
router.post('/settings', uploader.any(), checkCsrf, wrap(async (req, res) => {
  const grp = String(req.body._group || '');
  const rows = await all('SELECT * FROM settings WHERE grp=$1', [grp]);
  for (const r of rows) {
    const up = r.type === 'image' ? (await filesFor(req, `file_${r.key}`, 'site', { imagesOnly: true }))[0] : null;
    if (up) {
      if (r.public_id) await cloud.destroy(r.public_id);
      await q('UPDATE settings SET value=$1, public_id=$2, updated_at=now() WHERE key=$3', [up.url, up.public_id, r.key]);
    } else if (r.type === 'bool') {
      await q('UPDATE settings SET value=$1, updated_at=now() WHERE key=$2', [req.body[r.key] ? 'true' : 'false', r.key]);
    } else if (req.body[r.key] !== undefined) {
      await q('UPDATE settings SET value=$1, updated_at=now() WHERE key=$2', [String(req.body[r.key]).slice(0, 20000), r.key]);
    }
  }
  site.invalidate();
  if (!req.session.flash) flash(req, `${grp} settings saved.`);
  res.redirect(`/admin/settings?group=${encodeURIComponent(grp)}`);
}));

// ------------------------------------------------------------------ content collections
const coll = (req, next) => (COLLECTIONS[req.params.c] ? req.params.c : null);
router.get('/content', (req, res) => res.redirect('/admin/content/stats'));
router.get('/content/:c', wrap(async (req, res, next) => {
  const c = coll(req); if (!c) return next();
  res.render('admin/content', { title: COLLECTIONS[c].label, c, cfg: COLLECTIONS[c], rows: await site.items(c, { includeInactive: true }), edit: null });
}));
router.get('/content/:c/:id', wrap(async (req, res, next) => {
  const c = coll(req); if (!c) return next();
  const edit = req.params.id === 'new' ? { id: 'new', title: '', subtitle: '', body: '', image_url: '', link: '', sort: 0, active: true } : await one('SELECT * FROM items WHERE id=$1 AND collection=$2', [Number(req.params.id) || 0, c]);
  if (!edit) return next();
  res.render('admin/content', { title: COLLECTIONS[c].label, c, cfg: COLLECTIONS[c], rows: await site.items(c, { includeInactive: true }), edit });
}));
router.post('/content/:c/:id', ...multipart('image'), wrap(async (req, res, next) => {
  const c = coll(req); if (!c) return next();
  const b = req.body;
  const v = [String(b.title || '').slice(0, 500), String(b.subtitle || '').slice(0, 500), String(b.body || '').slice(0, 20000), String(b.link || '').slice(0, 1000), Number(b.sort) || 0, !!b.active];
  let id = req.params.id;
  if (id === 'new') {
    const max = await one('SELECT coalesce(max(sort),-1)+1 n FROM items WHERE collection=$1', [c]);
    if (!b.sort) v[4] = max.n;
    id = (await one('INSERT INTO items (collection,title,subtitle,body,link,sort,active) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id', [c, ...v])).id;
  } else {
    await q('UPDATE items SET title=$1, subtitle=$2, body=$3, link=$4, sort=$5, active=$6 WHERE id=$7 AND collection=$8', [...v, Number(id), c]);
  }
  const up = (await filesFor(req, 'image', c, { imagesOnly: true }))[0];
  if (up) {
    const old = await one('SELECT public_id FROM items WHERE id=$1', [id]);
    await q('UPDATE items SET image_url=$1, public_id=$2 WHERE id=$3', [up.url, up.public_id, id]);
    if (old && old.public_id) await cloud.destroy(old.public_id);
  } else if (b.remove_image) {
    const old = await one('SELECT public_id FROM items WHERE id=$1', [id]);
    await q("UPDATE items SET image_url='', public_id=NULL WHERE id=$1", [id]);
    if (old && old.public_id) await cloud.destroy(old.public_id);
  }
  flash(req, 'Saved.');
  res.redirect(`/admin/content/${c}`);
}));
router.post('/content/:c/:id/delete', wrap(async (req, res) => {
  const r = await one('DELETE FROM items WHERE id=$1 AND collection=$2 RETURNING public_id', [Number(req.params.id), req.params.c]);
  if (r && r.public_id) await cloud.destroy(r.public_id);
  flash(req, 'Deleted.');
  res.redirect(`/admin/content/${req.params.c}`);
}));

// ------------------------------------------------------------------ gallery
const slugify = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'album';
router.get('/gallery', wrap(async (req, res) => {
  const albums = await all(`SELECT a.*, (SELECT url FROM images WHERE album_id=a.id ORDER BY sort,id LIMIT 1) cover,
    (SELECT count(*) FROM images WHERE album_id=a.id)::int n FROM albums a ORDER BY sort, id`);
  res.render('admin/gallery', { title: 'Gallery', albums });
}));
router.post('/gallery', wrap(async (req, res) => {
  const title = String(req.body.title || '').trim();
  if (!title) { flash(req, 'Album title is required.', 'err'); return res.redirect('/admin/gallery'); }
  let slug = slugify(req.body.slug || title);
  if (await one('SELECT 1 FROM albums WHERE slug=$1', [slug])) slug += '-' + Date.now().toString(36);
  const max = await one('SELECT coalesce(max(sort),-1)+1 n FROM albums');
  const { id } = await one('INSERT INTO albums (slug,title,grp,description,sort) VALUES ($1,$2,$3,$4,$5) RETURNING id', [slug, title, String(req.body.grp || 'General').trim() || 'General', String(req.body.description || ''), max.n]);
  flash(req, 'Album created. Now upload photos.');
  res.redirect(`/admin/gallery/${id}`);
}));
router.get('/gallery/:id', wrap(async (req, res, next) => {
  const album = await one('SELECT * FROM albums WHERE id=$1', [Number(req.params.id) || 0]);
  if (!album) return next();
  const images = await all('SELECT * FROM images WHERE album_id=$1 ORDER BY sort, id', [album.id]);
  const groups = (await all('SELECT DISTINCT grp FROM albums ORDER BY grp')).map((r) => r.grp);
  res.render('admin/album', { title: album.title, album, images, groups });
}));
router.post('/gallery/:id', wrap(async (req, res) => {
  const b = req.body;
  await q('UPDATE albums SET title=$1, grp=$2, description=$3, sort=$4, active=$5, slug=$6 WHERE id=$7',
    [String(b.title || '').trim() || 'Untitled', String(b.grp || 'General').trim(), String(b.description || ''), Number(b.sort) || 0, !!b.active, slugify(b.slug || b.title), Number(req.params.id)]);
  flash(req, 'Album saved.');
  res.redirect(`/admin/gallery/${req.params.id}`);
}));
router.post('/gallery/:id/upload', ...multipart('photos', 60), wrap(async (req, res) => {
  const album = await one('SELECT * FROM albums WHERE id=$1', [Number(req.params.id)]);
  let sort = (await one('SELECT coalesce(max(sort),-1)+1 n FROM images WHERE album_id=$1', [album.id])).n;
  let n = 0;
  for (const up of await filesFor(req, 'photos', `gallery/${album.slug}`, { imagesOnly: true })) {
    await q('INSERT INTO images (album_id,url,public_id,sort) VALUES ($1,$2,$3,$4)', [album.id, up.url, up.public_id, sort++]);
    n++;
  }
  flash(req, n ? `${n} photo(s) uploaded.` : 'No images were uploaded — choose JPG/PNG/WebP files.', n ? 'ok' : 'err');
  res.redirect(`/admin/gallery/${album.id}`);
}));
router.post('/gallery/:id/images', wrap(async (req, res) => {
  // bulk update captions / order, and delete selected
  const ids = [].concat(req.body.img || []).map(Number).filter(Boolean);
  const del = new Set([].concat(req.body.del || []).map(Number));
  for (const id of ids) {
    if (del.has(id)) {
      const r = await one('DELETE FROM images WHERE id=$1 AND album_id=$2 RETURNING public_id', [id, Number(req.params.id)]);
      if (r && r.public_id) await cloud.destroy(r.public_id);
    } else {
      await q('UPDATE images SET caption=$1, sort=$2 WHERE id=$3 AND album_id=$4', [String(req.body[`cap_${id}`] || '').slice(0, 300), Number(req.body[`sort_${id}`]) || 0, id, Number(req.params.id)]);
    }
  }
  flash(req, del.size ? `Saved. ${del.size} photo(s) deleted.` : 'Saved.');
  res.redirect(`/admin/gallery/${req.params.id}`);
}));
router.post('/gallery/:id/delete', wrap(async (req, res) => {
  const imgs = await all('SELECT public_id FROM images WHERE album_id=$1 AND public_id IS NOT NULL', [Number(req.params.id)]);
  await q('DELETE FROM albums WHERE id=$1', [Number(req.params.id)]);
  for (const i of imgs) await cloud.destroy(i.public_id);
  flash(req, 'Album deleted.');
  res.redirect('/admin/gallery');
}));

// ------------------------------------------------------------------ documents
router.get('/documents', wrap(async (req, res) => {
  res.render('admin/documents', { title: 'Documents & PDFs', docs: await all('SELECT * FROM documents ORDER BY sort, id') });
}));
router.post('/documents', ...multipart('file'), wrap(async (req, res) => {
  const up = (await filesFor(req, 'file', 'documents'))[0];
  if (!up) { flash(req, 'Choose a file to upload.', 'err'); return res.redirect('/admin/documents'); }
  const max = await one('SELECT coalesce(max(sort),-1)+1 n FROM documents');
  await q('INSERT INTO documents (title,category,url,public_id,resource_type,bytes,sort) VALUES ($1,$2,$3,$4,$5,$6,$7)',
    [String(req.body.title || up.name).slice(0, 300), String(req.body.category || 'Brochure').slice(0, 100), up.url, up.public_id, up.resource_type, up.bytes, max.n]);
  flash(req, up.resource_type === 'local' ? 'Uploaded (stored on this server — the file is larger than Cloudinary’s 10 MB free-plan limit).' : 'Uploaded to Cloudinary.');
  res.redirect('/admin/documents');
}));
router.post('/documents/:id', wrap(async (req, res) => {
  const b = req.body;
  await q('UPDATE documents SET title=$1, category=$2, sort=$3, active=$4 WHERE id=$5', [String(b.title || '').slice(0, 300), String(b.category || '').slice(0, 100), Number(b.sort) || 0, !!b.active, Number(req.params.id)]);
  flash(req, 'Document saved.');
  res.redirect('/admin/documents');
}));
router.post('/documents/:id/delete', wrap(async (req, res) => {
  const r = await one('DELETE FROM documents WHERE id=$1 RETURNING public_id, resource_type', [Number(req.params.id)]);
  if (r && r.public_id) await cloud.destroy(r.public_id, r.resource_type);
  flash(req, 'Document deleted.');
  res.redirect('/admin/documents');
}));

// ------------------------------------------------------------------ stalls
router.get('/stalls', wrap(async (req, res) => {
  const stalls = await all('SELECT * FROM stalls ORDER BY num');
  const enquiries = await all(`SELECT data->>'stall' stall, count(*)::int n FROM registrations WHERE type='stall' GROUP BY 1`);
  res.render('admin/stalls', { title: 'Stalls & floor plan', stalls, enq: Object.fromEntries(enquiries.map((e) => [e.stall, e.n])) });
}));
async function stallRows(status) {
  const ok = ['available', 'reserved', 'booked'].includes(status);
  const stalls = await all(`SELECT * FROM stalls ${ok ? 'WHERE status=$1' : ''} ORDER BY num`, ok ? [status] : []);
  const enquiries = await all(`SELECT data->>'stall' stall, count(*)::int n FROM registrations WHERE type='stall' GROUP BY 1`);
  return stalls.map((s) => ({ ...s, enquiries: enquiries.filter((e) => (e.stall || '').startsWith(s.code + ' ') || e.stall === s.code).reduce((a, e) => a + e.n, 0) }));
}
const stallFile = (status, ext) => `stalls${['available', 'reserved', 'booked'].includes(status) ? '-' + status : ''}-${new Date().toISOString().slice(0, 10)}.${ext}`;
const STALL_COLS = [
  { key: 'code', label: 'Stall', width: 10 }, { key: 'size', label: 'Size', width: 9 }, { key: 'area_sqm', label: 'Area (sqm)', width: 11 },
  { key: 'status', label: 'Status', width: 12 }, { key: 'company', label: 'Company', width: 42 }, { key: 'notes', label: 'Notes', width: 36 },
  { key: 'enquiries', label: 'Enquiries', width: 11 },
];

router.get('/stalls/export.xlsx', wrap(async (req, res) => {
  const ExcelJS = require('exceljs');
  const rows = await stallRows(req.query.status);
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Stalls', { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = STALL_COLS.map((c) => ({ header: c.label, key: c.key, width: c.width }));
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F1B3D' } };
  for (const r of rows) {
    const row = ws.addRow({ ...r, enquiries: r.enquiries || '' });
    if (r.status === 'booked') row.getCell('status').font = { bold: true, color: { argb: 'FFC8102E' } };
    if (r.status === 'reserved') row.getCell('status').font = { bold: true, color: { argb: 'FFB7791F' } };
  }
  ws.autoFilter = { from: 'A1', to: `G${rows.length + 1}` };
  ws.addRow({});
  ws.addRow({ code: 'Total', area_sqm: rows.reduce((a, r) => a + (r.area_sqm || 0), 0), status: `${rows.length} stalls` }).font = { bold: true };
  res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').set('Content-Disposition', `attachment; filename="${stallFile(req.query.status, 'xlsx')}"`);
  res.send(Buffer.from(await wb.xlsx.writeBuffer()));
}));

router.get('/stalls/export.pdf', wrap(async (req, res) => {
  const { default: PDFDocument } = await import('pdfkit');
  const rows = await stallRows(req.query.status);
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 36 });
  res.set('Content-Type', 'application/pdf').set('Content-Disposition', `attachment; filename="${stallFile(req.query.status, 'pdf')}"`);
  doc.pipe(res);
  const left = doc.page.margins.left, usable = doc.page.width - left - doc.page.margins.right;
  const total = STALL_COLS.reduce((a, c) => a + c.width, 0);
  const cols = STALL_COLS.map((c) => ({ ...c, w: (c.width / total) * usable }));
  const count = (s) => rows.filter((r) => r.status === s).length;
  doc.font('Helvetica-Bold').fontSize(16).fillColor('#0f1b3d').text('Passenger Vehicle Expo - Stalls');
  doc.font('Helvetica').fontSize(9).fillColor('#555')
    .text(`Generated ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}  |  ${rows.length} stalls  |  Booked ${count('booked')}  |  Reserved ${count('reserved')}  |  Available ${count('available')}  |  Booked area ${rows.filter((r) => r.status === 'booked').reduce((a, r) => a + (r.area_sqm || 0), 0)} sqm`);
  doc.moveDown(0.8);
  const pad = 4;
  const header = () => {
    const y = doc.y;
    doc.rect(left, y, usable, 18).fill('#0f1b3d');
    let x = left;
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#fff');
    for (const c of cols) { doc.text(c.label, x + pad, y + 5, { width: c.w - pad * 2, lineBreak: false }); x += c.w; }
    doc.y = y + 18;
  };
  header();
  doc.font('Helvetica').fontSize(9);
  rows.forEach((r, i) => {
    const vals = cols.map((c) => String(c.key === 'area_sqm' ? `${r.area_sqm}` : c.key === 'enquiries' ? (r.enquiries || '') : (r[c.key] ?? '')));
    const h = Math.max(16, ...vals.map((v, j) => doc.heightOfString(v, { width: cols[j].w - pad * 2 }) + pad * 2));
    if (doc.y + h > doc.page.height - doc.page.margins.bottom) { doc.addPage(); header(); doc.font('Helvetica').fontSize(9); }
    const y = doc.y;
    if (i % 2) doc.rect(left, y, usable, h).fill('#f3f5f9');
    let x = left;
    vals.forEach((v, j) => {
      const c = cols[j];
      const bold = c.key === 'code' || (c.key === 'status' && r.status !== 'available');
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fillColor(c.key === 'status' ? ({ booked: '#c8102e', reserved: '#b7791f' }[r.status] || '#333') : '#222');
      doc.text(v, x + pad, y + pad, { width: c.w - pad * 2 });
      x += c.w;
    });
    doc.moveTo(left, y + h).lineTo(left + usable, y + h).lineWidth(0.5).strokeColor('#dde1ea').stroke();
    doc.y = y + h;
  });
  doc.end();
}));

router.post('/stalls', wrap(async (req, res) => {
  const codes = [].concat(req.body.code || []);
  for (const code of codes) {
    const status = ['available', 'reserved', 'booked'].includes(req.body[`status_${code}`]) ? req.body[`status_${code}`] : 'available';
    await q(`UPDATE stalls SET status=$1, company=$2, notes=$3, updated_at=now() WHERE code=$4 AND (status<>$1 OR company<>$2 OR notes<>$3)`,
      [status, String(req.body[`company_${code}`] || '').slice(0, 200), String(req.body[`notes_${code}`] || '').slice(0, 500), code]);
  }
  flash(req, 'Stalls updated.');
  res.redirect('/admin/stalls');
}));

// ------------------------------------------------------------------ admin users
router.get('/account', wrap(async (req, res) => {
  res.render('admin/account', { title: 'Admin users', users: await all('SELECT id,email,name,created_at FROM admin_users ORDER BY id') });
}));
router.post('/account/password', wrap(async (req, res) => {
  const u = await one('SELECT * FROM admin_users WHERE id=$1', [req.session.admin.id]);
  if (!(await bcrypt.compare(String(req.body.current || ''), u.password_hash))) { flash(req, 'Current password is incorrect.', 'err'); return res.redirect('/admin/account'); }
  if (String(req.body.next || '').length < 8 || req.body.next !== req.body.confirm) { flash(req, 'New password must be at least 8 characters and match the confirmation.', 'err'); return res.redirect('/admin/account'); }
  await q('UPDATE admin_users SET password_hash=$1 WHERE id=$2', [await bcrypt.hash(req.body.next, 12), u.id]);
  flash(req, 'Password changed.');
  res.redirect('/admin/account');
}));
router.post('/account/users', wrap(async (req, res) => {
  const email = String(req.body.email || '').toLowerCase().trim();
  if (!/^[^\s@]+@[^\s@]+$/.test(email) || String(req.body.password || '').length < 8) { flash(req, 'Enter a valid email and a password of at least 8 characters.', 'err'); return res.redirect('/admin/account'); }
  if (await one('SELECT 1 FROM admin_users WHERE email=$1', [email])) { flash(req, 'That email already has an account.', 'err'); return res.redirect('/admin/account'); }
  await q('INSERT INTO admin_users (email,name,password_hash) VALUES ($1,$2,$3)', [email, String(req.body.name || 'Admin').slice(0, 100), await bcrypt.hash(req.body.password, 12)]);
  flash(req, `Admin ${email} added.`);
  res.redirect('/admin/account');
}));
router.post('/account/users/:id/delete', wrap(async (req, res) => {
  if (Number(req.params.id) === req.session.admin.id) { flash(req, 'You cannot delete your own account.', 'err'); return res.redirect('/admin/account'); }
  await q('DELETE FROM admin_users WHERE id=$1', [Number(req.params.id)]);
  flash(req, 'Admin removed.');
  res.redirect('/admin/account');
}));

module.exports = router;
