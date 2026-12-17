-- Passenger Vehicle Expo – database schema (idempotent)

CREATE TABLE IF NOT EXISTS admin_users (
  id            SERIAL PRIMARY KEY,
  email         TEXT UNIQUE NOT NULL,
  name          TEXT NOT NULL DEFAULT 'Admin',
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Every editable single value on the site (text, long text, image, url, boolean, date)
CREATE TABLE IF NOT EXISTS settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL DEFAULT '',
  label      TEXT NOT NULL,
  grp        TEXT NOT NULL,
  type       TEXT NOT NULL DEFAULT 'text',   -- text | textarea | image | url | bool | date | html
  sort       INT  NOT NULL DEFAULT 0,
  public_id  TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Repeating content blocks (stats, visitor profile, sectors, benefits, press, partners…)
CREATE TABLE IF NOT EXISTS items (
  id         SERIAL PRIMARY KEY,
  collection TEXT NOT NULL,
  title      TEXT NOT NULL DEFAULT '',
  subtitle   TEXT NOT NULL DEFAULT '',
  body       TEXT NOT NULL DEFAULT '',
  image_url  TEXT NOT NULL DEFAULT '',
  public_id  TEXT,
  link       TEXT NOT NULL DEFAULT '',
  sort       INT  NOT NULL DEFAULT 0,
  active     BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS items_collection_idx ON items (collection, sort);

CREATE TABLE IF NOT EXISTS albums (
  id          SERIAL PRIMARY KEY,
  slug        TEXT UNIQUE NOT NULL,
  title       TEXT NOT NULL,
  grp         TEXT NOT NULL DEFAULT 'General',
  description TEXT NOT NULL DEFAULT '',
  sort        INT  NOT NULL DEFAULT 0,
  active      BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS images (
  id         SERIAL PRIMARY KEY,
  album_id   INT NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
  url        TEXT NOT NULL,
  public_id  TEXT,
  caption    TEXT NOT NULL DEFAULT '',
  sort       INT  NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS images_album_idx ON images (album_id, sort, id);

-- PDFs and downloadable files (brochures, exhibitor directories, floor plans)
CREATE TABLE IF NOT EXISTS documents (
  id         SERIAL PRIMARY KEY,
  title      TEXT NOT NULL,
  category   TEXT NOT NULL DEFAULT 'Brochure',
  url        TEXT NOT NULL,
  public_id  TEXT,
  resource_type TEXT,
  bytes      BIGINT,
  sort       INT  NOT NULL DEFAULT 0,
  active     BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Floor plan stalls
CREATE TABLE IF NOT EXISTS stalls (
  code       TEXT PRIMARY KEY,
  num        INT  NOT NULL,
  size       TEXT NOT NULL,           -- e.g. 3x3
  area_sqm   INT  NOT NULL,
  status     TEXT NOT NULL DEFAULT 'available',  -- available | reserved | booked
  company    TEXT NOT NULL DEFAULT '',
  notes      TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- All form submissions: visitor, exhibitor, award, contact, stall enquiry
CREATE TABLE IF NOT EXISTS registrations (
  id         SERIAL PRIMARY KEY,
  type       TEXT NOT NULL,
  ref_code   TEXT UNIQUE,
  name       TEXT NOT NULL DEFAULT '',
  email      TEXT NOT NULL DEFAULT '',
  mobile     TEXT NOT NULL DEFAULT '',
  company    TEXT NOT NULL DEFAULT '',
  data       JSONB NOT NULL DEFAULT '{}'::jsonb,
  status     TEXT NOT NULL DEFAULT 'new',   -- new | contacted | confirmed | rejected
  admin_notes TEXT NOT NULL DEFAULT '',
  ip         TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS registrations_type_idx ON registrations (type, created_at DESC);

-- Sessions (connect-pg-simple)
CREATE TABLE IF NOT EXISTS "session" (
  "sid"    varchar NOT NULL COLLATE "default" PRIMARY KEY,
  "sess"   json NOT NULL,
  "expire" timestamp(6) NOT NULL
);
CREATE INDEX IF NOT EXISTS "IDX_session_expire" ON "session" ("expire");
