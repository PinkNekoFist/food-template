CREATE TABLE users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  key_hash TEXT UNIQUE, -- SHA-256 of the password; the owner has none here because SYNC_KEY is used
  created INTEGER NOT NULL
);
INSERT INTO users (id, name, created) VALUES ('owner', '名單主人', 0);

CREATE TABLE marks (
  user TEXT NOT NULL,
  id TEXT NOT NULL, -- place ID in places.json
  visited INTEGER NOT NULL DEFAULT 0,
  rating INTEGER NOT NULL DEFAULT 0, -- 1: worth going again, -1: not worth it, 0: not rated
  note TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (user, id)
);

CREATE TABLE hidden (id TEXT PRIMARY KEY);

CREATE TABLE places (
  id TEXT PRIMARY KEY,
  position INTEGER NOT NULL, -- smallest first
  data TEXT NOT NULL -- one place as JSON, in the same format as in places.json
);
-- ('places', 'ready') means the places have been moved here and places.json is no longer used
-- 'list', 'auto', 'last', 'waiting', 'skipped', 'seen' and 'left' belong to the Google Maps list that is checked
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE photos (
  id TEXT PRIMARY KEY,
  user TEXT NOT NULL,
  place TEXT NOT NULL,
  data TEXT NOT NULL, -- a JPEG in Base64
  created INTEGER NOT NULL
);
CREATE INDEX photos_place ON photos (user, place);
