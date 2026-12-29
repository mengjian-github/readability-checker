-- Contact messages in the platform's Studio-inbox shape (owner-accounts.md):
-- the owner's Studio inbox reads production's shipsite_contact_messages.
-- Rows in another shape never reach it.
CREATE TABLE IF NOT EXISTS shipsite_contact_messages (
  id TEXT PRIMARY KEY,
  path TEXT,
  payload TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shipsite_contact_created ON shipsite_contact_messages (created_at);
