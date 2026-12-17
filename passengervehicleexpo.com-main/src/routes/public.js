const express = require('express');
const QRCode = require('qrcode');
const { q, one, all } = require('../db');
const site = require('../site');
const { FORMS, resolve, validate } = require('../forms');
const plan = require('../floorplan');
const cloud = require('../cloud');

const router = express.Router();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// --- tiny in-memory rate limit for form posts (per IP, 8 / 10 min)
const hits = new Map();
function limited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  list.push(now);
  hits.set(ip, list);
  return list.length > 8;
}

async function saveSubmission(type, req, data) {
  const row = await one(
    `INSERT INTO registrations (type,name,email,mobile,company,data,ip) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [type, data.name || '', data.email || '', data.mobile || '', data.company || '', data, req.ip]
  );
  const s = await site.settings();
  const yy = String(s.event_year || new Date().getFullYear()).slice(-2);
  const ref = `PVE${yy}-${FORMS[type].prefix}${String(row.id).padStart(5, '0')}`;
  await q('UPDATE registrations SET ref_code=$1 WHERE id=$2', [ref, row.id]);
  return ref;
}

// ------------------------------------------------------------------ pages
router.get('/', wrap(async (req, res) => {
  const [stats, visitor, sectors, benefits, partners, albums] = await Promise.all([
    site.items('stats'), site.items('visitor_profile'), site.items('sectors'), site.items('benefits'), site.items('partners'),
    all(`SELECT a.*, (SELECT url FROM images WHERE album_id=a.id ORDER BY sort,id LIMIT 1) cover,
         (SELECT count(*) FROM images WHERE album_id=a.id)::int n FROM albums a WHERE active ORDER BY sort, id LIMIT 6`),
  ]);
  const highlights = await all(`SELECT i.url FROM images i JOIN albums a ON a.id=i.album_id WHERE a.slug IN ('expo-2025-day-1-inauguration','expo-2025-day-2','expo-2025-day-3','expo-2025-day-1-electric-bus-launch') ORDER BY random() LIMIT 8`);
  res.render('home', { title: null, stats, visitor, sectors, benefits, partners, albums, highlights });
}));

router.get('/about', wrap(async (req, res) => {
  res.render('about', { title: 'About', partners: await site.items('partners'), stats: await site.items('stats') });
}));

router.get('/exhibit', wrap(async (req, res) => {
  const [sectors, marketing, benefits] = await Promise.all([site.items('sectors'), site.items('marketing'), site.items('benefits')]);
  res.render('exhibit', { title: 'Exhibit', sectors, marketing, benefits });
}));

router.get('/floor-plan', wrap(async (req, res) => {
  const stalls = await all('SELECT * FROM stalls ORDER BY num');
  const form = await resolve(FORMS.stall, site.items);
  res.render('floor-plan', { title: 'Floor Plan', stalls, form, values: {}, errors: {}, plan, open: false });
}));

router.get('/visitors', wrap(async (req, res) => {
  res.render('visitors', { title: 'Visitors', visitor: await site.items('visitor_profile'), benefits: await site.items('benefits') });
}));

router.get('/gallery', wrap(async (req, res) => {
  const albums = await all(`SELECT a.*, (SELECT url FROM images WHERE album_id=a.id ORDER BY sort,id LIMIT 1) cover,
     (SELECT count(*) FROM images WHERE album_id=a.id)::int n FROM albums a WHERE active ORDER BY sort, id`);
  const groups = [];
  for (const a of albums) {
    let g = groups.find((x) => x.name === a.grp);
    if (!g) groups.push((g = { name: a.grp, albums: [] }));
    g.albums.push(a);
  }
  res.render('gallery', { title: 'Gallery', groups });
}));

router.get('/gallery/:slug', wrap(async (req, res, next) => {
  const album = await one('SELECT * FROM albums WHERE slug=$1 AND active', [req.params.slug]);
  if (!album) return next();
  const images = await all('SELECT * FROM images WHERE album_id=$1 ORDER BY sort, id', [album.id]);
  const others = await all('SELECT slug, title FROM albums WHERE grp=$1 AND active AND id<>$2 ORDER BY sort', [album.grp, album.id]);
  res.render('album', { title: album.title, album, images, others });
}));

router.get('/press', wrap(async (req, res) => {
  res.render('press', { title: 'Press', press: await site.items('press') });
}));

router.get('/downloads', wrap(async (req, res) => {
  const docs = await all('SELECT * FROM documents WHERE active ORDER BY sort, id');
  res.render('downloads', { title: 'Downloads', docs });
}));

// Documents: PDFs on Cloudinary's free plan can't be fetched from their public URL, so hand out a
// short-lived signed download link instead (works for every file size the plan accepts).
router.get('/download/:id', wrap(async (req, res, next) => {
  const d = await one('SELECT * FROM documents WHERE id=$1 AND (active OR $2)', [Number(req.params.id) || 0, !!(req.session && req.session.admin)]);
  if (!d) return next();
  if (d.resource_type === 'raw' && d.public_id && cloud.configured) {
    return res.redirect(cloud.cloudinary.utils.private_download_url(d.public_id, '', { resource_type: 'raw', type: 'upload', expires_at: Math.floor(Date.now() / 1000) + 3600 }));
  }
  res.redirect(d.url);
}));

// ------------------------------------------------------------------ forms
const formPages = {
  visitor: { path: '/register/visitor', view: 'register', title: 'Visitor Registration', flag: 'visitor_reg_open', note: 'visitor_reg_note' },
  exhibitor: { path: '/register/exhibitor', view: 'register', title: 'Exhibitor Registration', flag: 'exhibitor_reg_open' },
  award: { path: '/register/award', view: 'register', title: 'Award Registration', flag: 'award_reg_open', note: 'award_reg_note' },
  contact: { path: '/contact', view: 'contact', title: 'Contact' },
};

for (const [type, page] of Object.entries(formPages)) {
  router.get(page.path, wrap(async (req, res) => {
    const form = await resolve(FORMS[type], site.items);
    const values = {};
    form.fields.forEach((f) => { if (f.value) values[f.name] = f.value; });
    res.render(page.view, { title: page.title, type, page, form, values, errors: {}, done: null });
  }));

  router.post(page.path, wrap(async (req, res) => {
    const s = await site.settings();
    const form = await resolve(FORMS[type], site.items);
    if (page.flag && !site.helpers.on(s[page.flag])) return res.redirect(page.path);
    if (req.body.website_url) return res.redirect(page.path); // honeypot
    if (limited(req.ip)) return res.status(429).render(page.view, { title: page.title, type, page, form, values: req.body, errors: { _form: 'Too many submissions. Please try again in a few minutes.' }, done: null });
    const { data, errors } = validate(form, req.body);
    if (Object.keys(errors).length) return res.status(422).render(page.view, { title: page.title, type, page, form, values: data, errors, done: null });
    const ref = await saveSubmission(type, req, data);
    if (type === 'visitor') return res.redirect(`/pass/${ref}`);
    res.render(page.view, { title: page.title, type, page, form, values: {}, errors: {}, done: { ref, name: data.name } });
  }));
}

router.post('/floor-plan', wrap(async (req, res) => {
  const form = await resolve(FORMS.stall, site.items);
  const stalls = await all('SELECT * FROM stalls ORDER BY num');
  if (req.body.website_url) return res.redirect('/floor-plan');
  const { data, errors } = validate(form, req.body);
  if (limited(req.ip)) errors._form = 'Too many submissions. Please try again later.';
  if (Object.keys(errors).length) return res.status(422).render('floor-plan', { title: 'Floor Plan', stalls, form, values: data, errors, plan, open: true });
  const ref = await saveSubmission('stall', req, data);
  req.session.flash = { type: 'ok', text: `Thank you! Your enquiry for stall ${data.stall} was received (ref ${ref}). Our team will call you shortly.` };
  res.redirect('/floor-plan#plan');
}));

// Visitor e-pass
router.get('/pass/:ref', wrap(async (req, res, next) => {
  const r = await one("SELECT * FROM registrations WHERE ref_code=$1 AND type='visitor'", [req.params.ref]);
  if (!r) return next();
  const qr = await QRCode.toDataURL(`${r.ref_code}|${r.name}|${r.mobile}`, { margin: 1, width: 320, color: { dark: '#0b1630' } });
  res.render('pass', { title: 'Visitor e-Pass', r, qr });
}));

router.get(['/pass', '/visitor-pass'], (req, res) => res.render('pass-lookup', { title: 'Find your e-Pass', error: null }));
router.post('/pass', wrap(async (req, res) => {
  const mobile = String(req.body.mobile || '').replace(/\D/g, '').slice(-10);
  if (mobile.length < 10) return res.render('pass-lookup', { title: 'Find your e-Pass', error: 'Enter the 10-digit mobile number you registered with.' });
  const r = await one(`SELECT ref_code FROM registrations WHERE type='visitor' AND right(regexp_replace(mobile,'\\D','','g'),10)=$1 ORDER BY id DESC LIMIT 1`, [mobile]);
  if (!r) return res.render('pass-lookup', { title: 'Find your e-Pass', error: 'No registration found for that number. Please register first.' });
  res.redirect(`/pass/${r.ref_code}`);
}));

// ------------------------------------------------------------------ old .php URLs → new pages
const legacy = {
  'index.php': '/', 'about.php': '/about', 'exhibition_details.php': '/exhibit', 'focused_sector.php': '/exhibit#sectors',
  'marketing_campaign.php': '/exhibit#marketing', 'floor_plan.php': '/floor-plan', 'exhibitor_registration.php': '/register/exhibitor',
  'exhibitor_reg.php': '/register/exhibitor', 'visitor_registration.php': '/register/visitor', 'visitor_profile.php': '/visitors',
  'visitor_pass.php': '/pass', 'visitor_pass_print.php': '/pass', 'award-registration.php': '/register/award', 'award_reg.php': '/register/award',
  'press_release.php': '/press', 'gallery.php': '/gallery', 'contact.php': '/contact', 'expo23.php': '/gallery/expo-2023',
  'expo25.php': '/gallery#passenger-vehicle-expo-2025', 'omnicon.php': '/gallery#omnicon-3', 'day1gallery.php': '/gallery/expo-2025-day-1-inauguration',
  'day2gallery.php': '/gallery/expo-2025-day-2', 'day3gallery.php': '/gallery/expo-2025-day-3', 'omnicon_event.php': '/gallery/omnicon-3-event',
  'omnicon_sponsor.php': '/gallery/omnicon-3-sponsors', 'omnicon_awards.php': '/gallery/omnicon-3-awards',
};
router.get(/^\/([a-z0-9_-]+)\.php$/i, (req, res, next) => {
  const name = req.params[0].toLowerCase() + '.php';
  const to = legacy[name] || (name.startsWith('expo23-page') ? '/gallery/expo-2023' : null);
  return to ? res.redirect(301, to) : next();
});

const ORIGIN = 'https://passengervehicleexpo.com';
router.get('/robots.txt', (req, res) => res.type('text/plain').send(`User-agent: *\nDisallow: /admin\n\nSitemap: ${ORIGIN}/sitemap.xml\n`));
router.get('/sitemap.xml', wrap(async (req, res) => {
  const pages = ['/', '/about', '/exhibit', '/floor-plan', '/visitors', '/gallery', '/press', '/downloads', '/contact', '/register/visitor', '/register/exhibitor', '/register/award'];
  const albums = await all('SELECT slug FROM albums ORDER BY id');
  const urls = pages.concat(albums.map((a) => `/gallery/${a.slug}`));
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${ORIGIN}${u}</loc></url>`).join('\n')}\n</urlset>\n`);
}));

module.exports = router;
