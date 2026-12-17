# Passenger Vehicle Expo 3.0 — website + admin

Node.js (Express + EJS) site backed by **PostgreSQL (Aiven)** with media on **Cloudinary**.

## Run locally

```bash
npm install
npm run db:init        # creates tables + seeds content (safe to re-run)
npm start              # http://localhost:3000   (admin: /admin)
```

Settings live in `.env` (database URL, Cloudinary keys, session secret, first admin login).

## What's where

| Path | Purpose |
|---|---|
| `server.js` | App entry |
| `src/routes/public.js` | Public pages, registration forms, e-pass, old `.php` URL redirects |
| `src/routes/admin.js` | Admin panel (login, registrations, content, gallery, documents, stalls, users) |
| `src/forms.js` | Field definitions for visitor / exhibitor / award / contact / stall forms |
| `src/floorplan.js` | Stall positions for the interactive 2027 floor plan |
| `scripts/schema.sql` | Database tables |
| `scripts/init-db.js` | Seeds content from the old site + 2027 brochure |
| `scripts/migrate-media.js` | Uploads any locally-hosted images/PDFs to Cloudinary |
| `views/` | Templates (`views/admin/` for the admin panel) |
| `original_site/` | The mirrored copy of the old website (some old PDFs >10 MB are still served from here) |

## Admin panel (`/admin`)

- **Registrations** — visitors, exhibitors, awards, contact messages, stall enquiries; search, status, notes, CSV export
- **Site content & settings** — every text, date, price, phone, link and hero image on the site
- **Sections & lists** — stats, visitor profile, sectors, benefits, marketing, press, partners, award/visitor categories
- **Gallery** — albums, multi-photo upload (Cloudinary), captions, ordering, delete
- **Documents & PDFs** — brochures/directories (Cloudinary; files over 10 MB are kept on the server)
- **Stalls & floor plan** — mark stalls available / reserved / booked; shown live on `/floor-plan`
- **Admin users** — change password, add/remove admins

## Deploying (Vercel)

The repo deploys to Vercel as-is (`server.js` exports the Express app; `public/` is served from the CDN).
Set these environment variables in the Vercel project: `DATABASE_URL`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`,
`CLOUDINARY_API_SECRET`, `CLOUDINARY_FOLDER`, `SESSION_SECRET`.

- Admin uploads go **directly from the browser to Cloudinary** (signed by `/admin/upload-sign`), so Vercel's 4.5 MB request limit doesn't apply. The Cloudinary free plan allows up to 10 MB per file.
- PDFs on Cloudinary are served through `/download/:id`, which issues a short-lived signed download link (free accounts block public PDF delivery).
- PDFs larger than 10 MB live in `public/files/` and `public/seed/` and are served by Vercel.
- `npm run db:init` and `npm run migrate:media` are run from your own computer, not on Vercel. `migrate:media` needs the local `original_site/` folder, which is not in git.

Any other Node 18+ host also works: `npm start` (uses `PORT`), with `NODE_ENV=production` for secure cookies.
