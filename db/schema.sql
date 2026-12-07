PRAGMA foreign_keys = ON;

CREATE TABLE locations (
  id TEXT PRIMARY KEY,               -- 'WV' | 'UWS'
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  shopify_location_id TEXT
);

CREATE TABLE cards (
  id INTEGER PRIMARY KEY,
  sku TEXT NOT NULL UNIQUE,          -- 'BT-000123'
  name TEXT NOT NULL,
  set_name TEXT NOT NULL,
  set_code TEXT,
  number TEXT NOT NULL,              -- as printed, e.g. 'RC23', '113/086', '023'
  language TEXT NOT NULL CHECK (language IN ('EN','JP')),
  grader TEXT CHECK (grader IN ('PSA','BGS','CGC')),
  grade TEXT,                        -- '9', '10', '9.5'
  cert_number TEXT UNIQUE,
  photo_path TEXT,                   -- local scan photo
  catalog_image_url TEXT,
  catalog_id TEXT,                   -- pokemontcg.io id when matched
  location_id TEXT NOT NULL REFERENCES locations(id),
  case_slot TEXT,                    -- 'Case B, slot 14'
  status TEXT NOT NULL CHECK (status IN ('listed','held','sold')),
  available INTEGER NOT NULL CHECK (available IN (0,1)),
  list_price_cents INTEGER NOT NULL,
  cost_basis_cents INTEGER,
  acquired_at TEXT NOT NULL,         -- ISO
  listed_at TEXT NOT NULL,
  sold_at TEXT,
  sold_channel TEXT CHECK (sold_channel IN ('pos','online')),
  shopify_product_id TEXT, shopify_variant_id TEXT, shopify_inventory_item_id TEXT, shopify_handle TEXT
);

CREATE TABLE price_comps (
  id INTEGER PRIMARY KEY,
  card_id INTEGER NOT NULL REFERENCES cards(id),
  source TEXT NOT NULL CHECK (source IN ('tcgplayer_market','ebay_sold_sample')),
  price_cents INTEGER NOT NULL,
  observed_at TEXT NOT NULL,
  note TEXT
);

CREATE TABLE price_changes (
  id INTEGER PRIMARY KEY,
  card_id INTEGER NOT NULL REFERENCES cards(id),
  old_cents INTEGER NOT NULL, new_cents INTEGER NOT NULL,
  reason TEXT NOT NULL,
  approved_by_role TEXT NOT NULL CHECK (approved_by_role IN ('staff','manager')),
  created_at TEXT NOT NULL
);

CREATE TABLE pull_tickets (
  id INTEGER PRIMARY KEY,
  card_id INTEGER NOT NULL REFERENCES cards(id),
  order_ref TEXT NOT NULL,
  location_id TEXT NOT NULL REFERENCES locations(id),
  status TEXT NOT NULL CHECK (status IN ('open','pulled')),
  created_at TEXT NOT NULL, pulled_at TEXT
);

CREATE TABLE events (                -- append-only audit log
  id INTEGER PRIMARY KEY,
  card_id INTEGER REFERENCES cards(id),
  type TEXT NOT NULL,                -- listed | sold | sale_rejected | held | released | reprice_approved | ticket_opened | ticket_pulled
  channel TEXT NOT NULL,             -- pos | online | desk | system
  location_id TEXT REFERENCES locations(id),
  message TEXT NOT NULL,             -- human-readable line shown in the feed
  created_at TEXT NOT NULL
);
CREATE TRIGGER events_no_update BEFORE UPDATE ON events BEGIN SELECT RAISE(ABORT, 'events is append-only'); END;
CREATE TRIGGER events_no_delete BEFORE DELETE ON events BEGIN SELECT RAISE(ABORT, 'events is append-only'); END;
