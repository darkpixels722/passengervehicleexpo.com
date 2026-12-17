require('dotenv').config({ quiet: true });
const path = require('path');
const express = require('express');
const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);
const helmet = require('helmet');
const compression = require('compression');
const { pool } = require('./src/db');
const site = require('./src/site');

const app = express();
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.set('trust proxy', 1);

app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
app.use(compression());
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(express.json({ limit: '1mb' }));

app.use(express.static(path.join(__dirname, 'public'), { maxAge: '7d' }));
// Media from the original site that hasn't been moved to Cloudinary yet
app.use('/legacy', express.static(path.join(__dirname, 'original_site'), { maxAge: '30d' }));

// Keep-alive / health check: touches the database so the Aiven service never sits idle.
// On Vercel it is called by the cron in vercel.json (once a day: the most the Vercel Hobby plan allows); on a normal server the
// timer at the bottom of this file does the same.
app.get('/healthz', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    const { rows } = await pool.query('SELECT now() AS db_time');
    res.json({ ok: true, db_time: rows[0].db_time });
  } catch (e) {
    console.error('[healthz]', e.message);
    res.status(503).json({ ok: false, error: 'database unavailable' });
  }
});

app.use(session({
  store: new PgSession({ pool, tableName: 'session', createTableIfMissing: false }),
  secret: process.env.SESSION_SECRET || 'dev-secret',
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 1000 * 60 * 60 * 12 },
}));

// Settings + helpers for every view
app.use(async (req, res, next) => {
  try {
    res.locals.s = await site.settings();
    res.locals.h = site.helpers;
    res.locals.path = req.path;
    res.locals.admin = req.session.admin || null;
    res.locals.flash = req.session.flash || null;
    delete req.session.flash;
    next();
  } catch (e) { next(e); }
});

app.use('/admin', require('./src/routes/admin'));
app.use('/', require('./src/routes/public'));

app.use((req, res) => res.status(404).render('error', { title: 'Page not found', code: 404, message: 'The page you are looking for does not exist or has moved.' }));
app.use((err, req, res, _next) => {
  console.error(err);
  if (!res.locals.s) return res.status(500).send('Server error — please try again shortly.');
  res.status(err.status || 500).render('error', { title: 'Something went wrong', code: err.status || 500, message: err.expose ? err.message : 'Please try again in a moment.' });
});

module.exports = app;

// Local / VPS: start a server. On Vercel the exported app is used as the function handler.
if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, () => console.log(`Passenger Vehicle Expo running on http://localhost:${port}`));
  // Keep the database active: a tiny query every 5 minutes.
  setInterval(() => pool.query('SELECT 1').catch((e) => console.error('[keep-alive]', e.message)), 5 * 60 * 1000).unref();
}
