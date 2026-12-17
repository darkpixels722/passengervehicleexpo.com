require('dotenv').config({ quiet: true });
const { Pool } = require('pg');

// node-postgres treats "sslmode=require" as full verification; Aiven's CA isn't
// bundled here, so strip it and encrypt without verifying the chain.
// To verify, download the CA from Aiven and set ssl: { ca: fs.readFileSync(...) }.
const connectionString = (process.env.DATABASE_URL || '').replace(/[?&]sslmode=[^&]*/, '');

// The Aiven free plan allows only 17 client connections in total, shared by every
// running instance — so keep each instance's pool small, and on Vercel release idle
// connections quickly (before the instance is suspended).
const onVercel = !!process.env.VERCEL;
const pool = new Pool({
  connectionString,
  ssl: { rejectUnauthorized: false },
  max: onVercel ? 2 : 5,
  idleTimeoutMillis: onVercel ? 5000 : 30000,
  connectionTimeoutMillis: 10000,
  // Postgres itself drops a connection that sits idle this long. Paused Vercel instances can't
  // close their sockets, so without this they would hold the few available slots indefinitely.
  options: `-c idle_session_timeout=${onVercel ? 15000 : 60000}`,
});
if (onVercel) {
  try { require('@vercel/functions').attachDatabasePool(pool); } catch (e) { console.error('[db] attachDatabasePool unavailable', e.message); }
}

pool.on('error', (err) => console.error('[db] idle client error', err.message));

// A pooled connection may have been dropped by the server while this instance was paused;
// retry once on a fresh connection in that case.
const dropped = (e) => e && (e.code === '57P05' || e.code === '57P01' || /Connection terminated|ECONNRESET|EPIPE/i.test(e.message || ''));
const q = async (text, params) => {
  try { return await pool.query(text, params); } catch (e) { if (dropped(e)) return pool.query(text, params); throw e; }
};
const one = async (text, params) => (await q(text, params)).rows[0] || null;
const all = async (text, params) => (await q(text, params)).rows;

module.exports = { pool, q, one, all };
