-- Canonical schema for the Shipsite auth module and the site's own Stripe
-- fulfillment. The runtime modules CREATE TABLE IF NOT EXISTS these too, so
-- applying this migration only makes them explicit and inspectable.
CREATE TABLE IF NOT EXISTS shipsite_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL,
  user_sub TEXT NOT NULL,
  user_email TEXT,
  expires_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_shipsite_sessions_token ON shipsite_sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_shipsite_sessions_expiry ON shipsite_sessions(expires_at);

CREATE TABLE IF NOT EXISTS shipsite_auth_identities (
  sub TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  user_sub TEXT NOT NULL,
  name TEXT,
  picture TEXT,
  created_at_ms INTEGER NOT NULL,
  updated_at_ms INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shipsites_auth_identities_email ON shipsite_auth_identities(email);

CREATE TABLE IF NOT EXISTS shipsite_pay_orders (
  order_id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'stripe',
  provider_session_id TEXT,
  provider_subscription_id TEXT,
  tier_id TEXT,
  period TEXT,
  amount_cents INTEGER,
  amount_usd REAL,
  currency TEXT,
  livemode INTEGER NOT NULL DEFAULT 0,
  buyer_email TEXT,
  user_sub TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shipsite_pay_orders_sub ON shipsite_pay_orders(provider_subscription_id);

CREATE TABLE IF NOT EXISTS shipsite_entitlements (
  user_ref TEXT NOT NULL,
  tier_id TEXT NOT NULL,
  order_id TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  source TEXT NOT NULL DEFAULT 'stripe',
  granted_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_ref, tier_id)
);

CREATE TABLE IF NOT EXISTS shipsite_pay_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT,
  order_id TEXT,
  processed_at_ms INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS shipsite_pay_refunds (
  refund_id TEXT PRIMARY KEY,
  order_id TEXT,
  amount_cents INTEGER,
  currency TEXT,
  processed_at_ms INTEGER NOT NULL
);
