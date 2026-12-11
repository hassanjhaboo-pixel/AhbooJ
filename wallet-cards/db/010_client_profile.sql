-- Wallet Cards: the client profile. More public details for the business page,
-- private notes for the operator, and a shelf of brand assets.
-- Run after 009_google_wallet.sql, in the same Supabase project. Safe to run more than once.

-- Shown on the business page.
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS specialties text CHECK (specialties IS NULL OR length(specialties) <= 300);
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS why_us text CHECK (why_us IS NULL OR length(why_us) <= 500);
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS directions text CHECK (directions IS NULL OR length(directions) <= 300);
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS tiktok text CHECK (tiktok IS NULL OR tiktok ~ '^[A-Za-z0-9._]{1,30}$');
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS facebook text CHECK (facebook IS NULL OR facebook ~ '^https://');

-- Only the operator sees these.
CREATE TABLE IF NOT EXISTS client_profiles (
  business_id  uuid PRIMARY KEY REFERENCES businesses(id) ON DELETE CASCADE,
  audience     text CHECK (audience IS NULL OR length(audience) <= 500),
  voice        text CHECK (voice IS NULL OR length(voice) <= 500),
  fonts        text CHECK (fonts IS NULL OR length(fonts) <= 200),
  goals        text CHECK (goals IS NULL OR length(goals) <= 500),
  notes        text CHECK (notes IS NULL OR length(notes) <= 2000),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

-- Logos, pictures and artwork kept for the client. Redrawn on upload like
-- every other picture; never shown publicly unless copied to the page or card.
CREATE TABLE IF NOT EXISTS brand_assets (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id  uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  label        text NOT NULL CHECK (length(label) BETWEEN 1 AND 60),
  mime         text NOT NULL CHECK (mime IN ('image/png', 'image/webp')),
  data         bytea NOT NULL CHECK (length(data) BETWEEN 100 AND 2500000),
  width        int NOT NULL,
  height       int NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS brand_assets_business ON brand_assets (business_id, created_at);

ALTER TABLE client_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE brand_assets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON client_profiles, brand_assets FROM anon, authenticated;
