CREATE TABLE IF NOT EXISTS members (
 name text PRIMARY KEY, password text NOT NULL, admin boolean DEFAULT false,
 blocked boolean DEFAULT false, created timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS books (
 id serial PRIMARY KEY, author text REFERENCES members, title text NOT NULL, genre text NOT NULL,
 summary text NOT NULL, object_key text NOT NULL, cover text DEFAULT '', art text DEFAULT '',
 live boolean DEFAULT false, hidden boolean DEFAULT false, updated timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS shelf (
 member text REFERENCES members, book integer REFERENCES books, saved boolean DEFAULT false,
 position integer DEFAULT 0, opened boolean DEFAULT false, note text DEFAULT '', updated timestamptz DEFAULT now(),
 PRIMARY KEY(member,book)
);
CREATE TABLE IF NOT EXISTS reviews (
 member text REFERENCES members, book integer REFERENCES books, comment text NOT NULL,
 PRIMARY KEY(member,book)
);

-- 3.1 additive migration. Existing accounts remain username-only until linked.
ALTER TABLE members ADD COLUMN IF NOT EXISTS email text;
ALTER TABLE members ADD COLUMN IF NOT EXISTS session_version integer NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX IF NOT EXISTS members_verified_email ON members(lower(email)) WHERE email IS NOT NULL;
CREATE TABLE IF NOT EXISTS recoveries(
 member text REFERENCES members, slot text, book integer NOT NULL,
 snapshot bytea NOT NULL, updated timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(member,slot)
);
CREATE TABLE IF NOT EXISTS owned_assets(
 asset text PRIMARY KEY, member text REFERENCES members, created timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS google_identities (
 subject text PRIMARY KEY,
 member text UNIQUE NOT NULL REFERENCES members(name) ON DELETE CASCADE
);

-- A fresh Render library stores encrypted bytes and unit-length embeddings here.
CREATE TABLE IF NOT EXISTS library_objects (
 key text PRIMARY KEY, ciphertext bytea NOT NULL
);
ALTER TABLE books ADD COLUMN IF NOT EXISTS embedding real[];
CREATE TABLE IF NOT EXISTS library_meta (key text PRIMARY KEY, value text NOT NULL);
