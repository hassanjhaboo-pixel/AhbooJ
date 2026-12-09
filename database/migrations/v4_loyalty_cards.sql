-- AhbooJ OS v4: QR loyalty cards (stamp card, referrals, rebooking nudges)
-- Run in the Supabase SQL Editor after v3.
--
-- Security model: unlike the older OS tables, these tables are NOT open to the
-- anon key. Customers' cards are public web pages, so every read and write goes
-- through server code using the service-role key (src/lib/loyalty/server.ts).
-- RLS is on with no policies, and anon/authenticated grants are revoked
-- (the default privileges in grants.sql would otherwise hand them out).

-- ============================================================
-- 1. Settings (one row)
-- ============================================================
CREATE TABLE IF NOT EXISTS loyalty_settings (
  id                 integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  business_name      text    NOT NULL DEFAULT 'AhbooJ Desserts',
  stamps_needed      integer NOT NULL DEFAULT 5 CHECK (stamps_needed BETWEEN 1 AND 50),
  reward_text        text    NOT NULL DEFAULT 'Your next dessert is free',
  min_spend          numeric(10,2) NOT NULL DEFAULT 0,
  referral_bonus     integer NOT NULL DEFAULT 1 CHECK (referral_bonus BETWEEN 0 AND 10),
  rebook_days        integer NOT NULL DEFAULT 21 CHECK (rebook_days BETWEEN 1 AND 365),
  lapsed_days        integer NOT NULL DEFAULT 60 CHECK (lapsed_days BETWEEN 2 AND 730),
  whatsapp_number    text,                      -- business WhatsApp, digits only, e.g. 18685551234
  reminder_template  text    NOT NULL DEFAULT 'Hi {name}, it''s {business}! Craving something sweet this week? You''re on {stamps} of {needed} stamps. Your card: {link}',
  staff_pin_hash     text,                      -- scrypt "salt:hash", set from the Loyalty page
  updated_at         timestamptz NOT NULL DEFAULT now()
);
INSERT INTO loyalty_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- ============================================================
-- 2. Cards (one per customer)
-- ============================================================
CREATE TABLE IF NOT EXISTS loyalty_cards (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id       uuid NOT NULL UNIQUE REFERENCES customers(id) ON DELETE CASCADE,
  phone             text NOT NULL UNIQUE,       -- normalised digits, e.g. 18685551234
  display_name      text NOT NULL,              -- name typed at sign-up, shown on the card
  token             text NOT NULL UNIQUE,       -- secret part of the card URL
  referral_code     text NOT NULL UNIQUE,
  referred_by_card  uuid REFERENCES loyalty_cards(id) ON DELETE SET NULL,
  referral_paid     boolean NOT NULL DEFAULT false,
  consent_at        timestamptz,                -- ticked "message me" at sign-up
  created_at        timestamptz NOT NULL DEFAULT now()
);

-- ============================================================
-- 3. Stamp ledger: one row per event, balance = sum(delta)
-- ============================================================
CREATE TABLE IF NOT EXISTS loyalty_stamps (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  card_id     uuid NOT NULL REFERENCES loyalty_cards(id) ON DELETE CASCADE,
  kind        text NOT NULL CHECK (kind IN ('stamp', 'referral_bonus', 'redeem', 'void')),
  delta       integer NOT NULL,
  amount      numeric(10,2),                   -- purchase amount, if entered
  note        text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_loyalty_stamps_card ON loyalty_stamps(card_id, created_at);
CREATE INDEX IF NOT EXISTS idx_loyalty_stamps_date ON loyalty_stamps(created_at);

-- ============================================================
-- 4. Reminder log (so nobody is nudged twice in a week)
-- ============================================================
CREATE TABLE IF NOT EXISTS loyalty_reminders (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  card_id   uuid NOT NULL REFERENCES loyalty_cards(id) ON DELETE CASCADE,
  channel   text NOT NULL DEFAULT 'whatsapp',
  sent_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_loyalty_reminders_card ON loyalty_reminders(card_id, sent_at);

-- ============================================================
-- 5. Failed staff PIN attempts (rate limiting)
-- ============================================================
CREATE TABLE IF NOT EXISTS loyalty_pin_attempts (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ip          text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_loyalty_pin_attempts ON loyalty_pin_attempts(ip, created_at);

-- ============================================================
-- 6. Find an existing CRM customer by phone, whatever format it was typed in
-- ============================================================
CREATE OR REPLACE FUNCTION loyalty_find_customer_by_phone(p_digits text)
RETURNS uuid
LANGUAGE sql STABLE
AS $$
  SELECT id FROM customers
  WHERE phone IS NOT NULL
    AND length(regexp_replace(phone, '\D', '', 'g')) >= 7
    AND right(regexp_replace(phone, '\D', '', 'g'), 7) = right(p_digits, 7)
    AND (
      length(regexp_replace(phone, '\D', '', 'g')) = 7
      OR right(regexp_replace(phone, '\D', '', 'g'), 10) = right(p_digits, 10)
    )
  ORDER BY created_at
  LIMIT 1
$$;

-- ============================================================
-- 7. Lock everything down to the service role
-- ============================================================
ALTER TABLE loyalty_settings     ENABLE ROW LEVEL SECURITY;
ALTER TABLE loyalty_cards        ENABLE ROW LEVEL SECURITY;
ALTER TABLE loyalty_stamps       ENABLE ROW LEVEL SECURITY;
ALTER TABLE loyalty_reminders    ENABLE ROW LEVEL SECURITY;
ALTER TABLE loyalty_pin_attempts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON loyalty_settings, loyalty_cards, loyalty_stamps, loyalty_reminders, loyalty_pin_attempts
  FROM anon, authenticated;
GRANT ALL ON loyalty_settings, loyalty_cards, loyalty_stamps, loyalty_reminders, loyalty_pin_attempts
  TO service_role;

REVOKE ALL ON FUNCTION loyalty_find_customer_by_phone(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION loyalty_find_customer_by_phone(text) TO service_role;
