-- Wallet Cards, step 1: the core tables.
-- Run once in the Supabase SQL Editor of the NEW project for this business
-- (not the AhbooJ Desserts project), then run later steps' files in order.
--
-- Security model: every table is closed to the browser keys (anon, authenticated).
-- The app reaches the database only from server code, through DATABASE_URL.
-- Customer cards are public pages opened by a secret token, so the server is the
-- one place that decides who may see or change what.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================
-- 1. Businesses: one row per client
-- ============================================================
CREATE TABLE IF NOT EXISTS businesses (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug           text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),  -- used in the join link: /j/<slug>
  name           text NOT NULL,
  kind           text NOT NULL DEFAULT 'beauty',       -- beauty, food, fitness, pets, cars, other
  plan           text NOT NULL DEFAULT 'starter' CHECK (plan IN ('starter', 'plus', 'founding')),
  status         text NOT NULL DEFAULT 'active' CHECK (status IN ('trial', 'active', 'paused', 'cancelled')),
  trial_ends_on  date,
  monthly_fee    numeric(10,2) NOT NULL DEFAULT 300,   -- TT$
  -- Card look. Hex colours, as Apple and Google Wallet take them later.
  bg_color       text NOT NULL DEFAULT '#1f3a32' CHECK (bg_color ~ '^#[0-9a-fA-F]{6}$'),
  fg_color       text NOT NULL DEFAULT '#ffffff' CHECK (fg_color ~ '^#[0-9a-fA-F]{6}$'),
  label_color    text NOT NULL DEFAULT '#d8e6df' CHECK (label_color ~ '^#[0-9a-fA-F]{6}$'),
  logo_url       text,
  -- Back of the card
  whatsapp       text,             -- digits only, e.g. 18685551234
  booking_url    text,
  instagram      text,             -- handle without @
  address        text,
  hours          text,
  created_at     timestamptz NOT NULL DEFAULT now()
);

-- ============================================================
-- 2. Programs: the card rules, one row per business
-- ============================================================
CREATE TABLE IF NOT EXISTS programs (
  business_id     uuid PRIMARY KEY REFERENCES businesses(id) ON DELETE CASCADE,
  stamps_needed   integer NOT NULL DEFAULT 6 CHECK (stamps_needed BETWEEN 2 AND 20),
  reward_text     text    NOT NULL DEFAULT 'A free visit',
  mid_stamp       integer CHECK (mid_stamp IS NULL OR mid_stamp >= 1),   -- halfway reward unlocks here
  mid_reward      text,                                                  -- e.g. '25% off your next set'
  head_start      integer NOT NULL DEFAULT 0 CHECK (head_start BETWEEN 0 AND 3),  -- free stamps on joining
  referral_bonus  integer NOT NULL DEFAULT 1 CHECK (referral_bonus BETWEEN 0 AND 5),
  surprise_every  integer CHECK (surprise_every IS NULL OR surprise_every >= 2),  -- a surprise stamp every Nth visit
  levels_on       boolean NOT NULL DEFAULT false,                        -- Silver, Gold, Legacy (Plus plan)
  silver_perk     text,
  gold_perk       text,
  legacy_perk     text,
  rebook_days     integer NOT NULL DEFAULT 21 CHECK (rebook_days BETWEEN 1 AND 365),
  lapsed_days     integer NOT NULL DEFAULT 60 CHECK (lapsed_days BETWEEN 2 AND 730),
  signer          text    NOT NULL DEFAULT 'the team',                   -- who messages are signed by
  CHECK (mid_stamp IS NULL OR mid_stamp < stamps_needed),
  CHECK ((mid_stamp IS NULL) = (mid_reward IS NULL))
);

-- ============================================================
-- 3. Customers: one card per customer per business
-- ============================================================
CREATE TABLE IF NOT EXISTS customers (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id    uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name           text NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
  phone          text NOT NULL CHECK (phone ~ '^[0-9]{7,15}$'),   -- digits only
  token          text NOT NULL UNIQUE,     -- secret part of the card link: /c/<token>
  scan_code      text NOT NULL UNIQUE,     -- what the card's QR holds; staff scan it to stamp
  referral_code  text NOT NULL,
  referred_by    uuid REFERENCES customers(id) ON DELETE SET NULL,
  referral_paid  boolean NOT NULL DEFAULT false,
  consent_at     timestamptz,              -- ticked "message me" when joining
  birthday_md    text CHECK (birthday_md IS NULL OR birthday_md ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'),
  usual          text,                     -- staff note: their usual order or service
  personal_note  text,                     -- staff note: one personal detail
  joined_at      timestamptz NOT NULL DEFAULT now(),
  last_visit_at  timestamptz,
  UNIQUE (business_id, phone),
  UNIQUE (business_id, referral_code)
);
CREATE INDEX IF NOT EXISTS idx_customers_business ON customers(business_id, last_visit_at);

-- ============================================================
-- 4. Card events: the stamp ledger. Balance = sum(delta).
--    Nothing is edited or deleted: a mistake is undone with a 'void' row
--    that points at the event it cancels and reverses its delta.
-- ============================================================
CREATE TABLE IF NOT EXISTS card_events (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id  uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  customer_id  uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  kind         text NOT NULL CHECK (kind IN ('join_bonus', 'stamp', 'referral_bonus', 'surprise', 'redeem', 'mid_used', 'void')),
  delta        integer NOT NULL DEFAULT 0,
  voids_event  uuid UNIQUE REFERENCES card_events(id),   -- set only on 'void' rows; one void per event
  amount       numeric(10,2),             -- purchase amount, if entered
  staff_label  text,                      -- who did it at the counter
  created_at   timestamptz NOT NULL DEFAULT now(),
  CHECK ((kind = 'void') = (voids_event IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_events_customer ON card_events(customer_id, created_at);
CREATE INDEX IF NOT EXISTS idx_events_business ON card_events(business_id, created_at);

-- ============================================================
-- 5. Card state per customer, worked out from the ledger
-- ============================================================
-- security_invoker: the view obeys the same RLS as its tables, so it is never a way around them.
-- Each total is worked out for one customer at a time, from that customer's own
-- events, so asking about one card stays fast however big the ledger gets.
CREATE OR REPLACE VIEW customer_state WITH (security_invoker = true) AS
SELECT
  c.id AS customer_id,
  c.business_id,
  COALESCE(t.stamps, 0)::int     AS stamps,
  COALESCE(t.cards_done, 0)::int AS cards_done,
  COALESCE(t.visits, 0)::int     AS visits,
  EXISTS (
    SELECT 1 FROM card_events m
    WHERE m.customer_id = c.id AND m.kind = 'mid_used'
      AND m.created_at > COALESCE(t.last_redeem, '-infinity')
      AND NOT EXISTS (SELECT 1 FROM card_events v WHERE v.voids_event = m.id)
  ) AS mid_used
FROM customers c
LEFT JOIN LATERAL (
  -- this customer's events that have not been voided (void rows themselves excluded)
  SELECT sum(e.delta)                                    AS stamps,
         count(*) FILTER (WHERE e.kind = 'redeem')       AS cards_done,
         count(*) FILTER (WHERE e.kind = 'stamp')        AS visits,
         max(e.created_at) FILTER (WHERE e.kind = 'redeem') AS last_redeem
  FROM card_events e
  WHERE e.customer_id = c.id AND e.kind <> 'void'
    AND NOT EXISTS (SELECT 1 FROM card_events v WHERE v.voids_event = e.id)
) t ON true;

-- ============================================================
-- 6. Lock everything down: server code only
-- ============================================================
ALTER TABLE businesses  ENABLE ROW LEVEL SECURITY;
ALTER TABLE programs    ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers   ENABLE ROW LEVEL SECURITY;
ALTER TABLE card_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON businesses, programs, customers, card_events, customer_state FROM anon, authenticated;
