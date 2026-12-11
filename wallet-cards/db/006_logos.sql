-- Wallet Cards: uploaded logos.
-- Run after 005_operator.sql, in the same Supabase project. Safe to run more than once.
--
-- A logo is small (the phone shrinks and trims it before upload, to at most
-- 512 x 512 pixels), so it is kept in the database next to the business,
-- with no separate file storage or key to manage. Apple and Google Wallet
-- (step 7) will read it from here too.

CREATE TABLE IF NOT EXISTS business_logos (
  business_id  uuid PRIMARY KEY REFERENCES businesses(id) ON DELETE CASCADE,
  mime         text NOT NULL CHECK (mime IN ('image/png', 'image/jpeg', 'image/webp')),
  data         bytea NOT NULL CHECK (length(data) BETWEEN 100 AND 400000),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

-- Goes up by one on every upload, so phones fetch the new picture at once
-- instead of showing the old one from their cache.
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS logo_version int;

ALTER TABLE business_logos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON business_logos FROM anon, authenticated;
