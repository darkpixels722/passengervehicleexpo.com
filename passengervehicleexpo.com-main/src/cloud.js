require('dotenv').config({ quiet: true });
const cloudinary = require('cloudinary').v2;
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const configured = !!(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET);
if (configured) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}
const FOLDER = process.env.CLOUDINARY_FOLDER || 'passengervehicleexpo';
const LOCAL_DIR = path.join(__dirname, '..', 'public', 'uploads');
// Cloudinary free plan rejects single files above 10 MB.
const CLOUD_MAX_BYTES = 10 * 1024 * 1024;

function saveLocal(buffer, originalName) {
  if (process.env.VERCEL) {
    const e = new Error('This file could not be stored: Vercel has no writable disk and Cloudinary accepts files up to 10 MB on the free plan.');
    e.expose = true; e.status = 413; throw e;
  }
  fs.mkdirSync(LOCAL_DIR, { recursive: true });
  const ext = path.extname(originalName || '').toLowerCase() || '';
  const name = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
  fs.writeFileSync(path.join(LOCAL_DIR, name), buffer);
  return { url: `/uploads/${name}`, public_id: null, resource_type: 'local', bytes: buffer.length };
}

/**
 * Upload a buffer. Images go to Cloudinary as images; PDFs and other files as "raw"
 * (raw delivery works on all plans, unlike PDF-as-image delivery).
 * Falls back to local disk if Cloudinary is unavailable or the file is too large.
 */
async function upload(buffer, { originalName = '', subfolder = 'misc', kind } = {}) {
  const isPdf = /\.pdf$/i.test(originalName) || kind === 'pdf';
  const resource_type = isPdf ? 'raw' : 'image';
  if (!configured || buffer.length > CLOUD_MAX_BYTES) return saveLocal(buffer, originalName);
  const base = path.basename(originalName, path.extname(originalName)).replace(/[^a-z0-9_-]+/gi, '-').slice(0, 60) || 'file';
  const opts = {
    folder: `${FOLDER}/${subfolder}`,
    resource_type,
    public_id: isPdf ? `${base}-${Date.now()}.pdf` : `${base}-${Date.now()}`,
    overwrite: false,
  };
  try {
    const res = await new Promise((resolve, reject) => {
      const s = cloudinary.uploader.upload_stream(opts, (err, r) => (err ? reject(err) : resolve(r)));
      s.end(buffer);
    });
    return { url: res.secure_url, public_id: res.public_id, resource_type, bytes: res.bytes };
  } catch (e) {
    console.error('[cloudinary] upload failed, saving locally:', e.message || e);
    return saveLocal(buffer, originalName);
  }
}

async function destroy(public_id, resource_type = 'image') {
  if (!configured || !public_id) return;
  try { await cloudinary.uploader.destroy(public_id, { resource_type: resource_type === 'raw' ? 'raw' : 'image' }); }
  catch (e) { console.error('[cloudinary] destroy failed', e.message || e); }
}

/** Delivery URL with automatic format/quality and optional width (only for Cloudinary images). */
function img(url, width) {
  if (!url) return '';
  if (!url.includes('res.cloudinary.com') || !url.includes('/image/upload/')) return url;
  const t = ['f_auto', 'q_auto'];
  if (width) t.push(`w_${width}`, 'c_limit');
  return url.replace('/image/upload/', `/image/upload/${t.join(',')}/`);
}

module.exports = { cloudinary, configured, upload, destroy, img, FOLDER };
