-- Messages from the contact form (POST /api/_site/contact).
CREATE TABLE IF NOT EXISTS contact_messages (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  message TEXT NOT NULL,
  page_path TEXT,
  visit_key TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_contact_created ON contact_messages (created_at);
CREATE INDEX IF NOT EXISTS idx_contact_visit ON contact_messages (visit_key, created_at);
