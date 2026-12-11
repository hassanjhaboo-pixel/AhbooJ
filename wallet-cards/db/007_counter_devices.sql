-- Wallet Cards: counter screens must be paired before a PIN works on them.
-- Run after 006_logos.sql, in the same Supabase project. Safe to run more than once.
--
-- Before this, anyone on the internet could open /counter/<slug> and guess PINs,
-- and five wrong guesses locked the real staff out for 15 minutes. Now the owner
-- (or the operator) makes a one-time link, opens it on the shop's phone or
-- tablet, and only that device gets the PIN pad. Only hashes of the secrets
-- are stored, like logins.

CREATE TABLE IF NOT EXISTS counter_pairings (
  token_hash   text PRIMARY KEY,
  business_id  uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  expires_at   timestamptz NOT NULL,
  used_at      timestamptz
);

CREATE TABLE IF NOT EXISTS counter_devices (
  token_hash    text PRIMARY KEY,
  business_id   uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  label         text NOT NULL CHECK (length(label) BETWEEN 1 AND 40),
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_seen_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS counter_devices_business ON counter_devices (business_id);

ALTER TABLE counter_pairings ENABLE ROW LEVEL SECURITY;
ALTER TABLE counter_devices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON counter_pairings, counter_devices FROM anon, authenticated;
