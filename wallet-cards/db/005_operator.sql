-- Wallet Cards, step 6: contractors, leads, payments and commission.
-- Run after 004_speed_and_followup.sql, in the same Supabase project. Safe to run more than once.

-- ============================================================
-- 1. Contractors: people who sell the card for you, with their own login
-- ============================================================
CREATE TABLE IF NOT EXISTS contractors (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
  phone       text NOT NULL UNIQUE CHECK (phone ~ '^[0-9]{7,15}$'),
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE accounts ADD COLUMN IF NOT EXISTS contractor_id uuid REFERENCES contractors(id) ON DELETE CASCADE;
ALTER TABLE accounts DROP CONSTRAINT IF EXISTS accounts_role_check;
ALTER TABLE accounts ADD CONSTRAINT accounts_role_check CHECK (role IN ('operator', 'owner', 'contractor'));
-- Owners belong to a business, contractors to a contractor row, the operator to neither.
ALTER TABLE accounts DROP CONSTRAINT IF EXISTS accounts_check;
ALTER TABLE accounts DROP CONSTRAINT IF EXISTS accounts_links_check;
ALTER TABLE accounts ADD CONSTRAINT accounts_links_check CHECK (
  (role = 'owner') = (business_id IS NOT NULL) AND (role = 'contractor') = (contractor_id IS NOT NULL)
);

-- ============================================================
-- 2. Clients: who brought them in, and their commission rate.
--    The rate is fixed at the client's first payment: 0.75 when they are the
--    contractor's 4th, 8th, 12th... paying client, otherwise 0.25.
-- ============================================================
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS contractor_id uuid REFERENCES contractors(id) ON DELETE SET NULL;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS commission_rate numeric(3,2) CHECK (commission_rate IS NULL OR commission_rate BETWEEN 0 AND 1);
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS client_number int;   -- 1st, 2nd, 3rd... paying client of that contractor
CREATE INDEX IF NOT EXISTS idx_businesses_contractor ON businesses(contractor_id);

-- ============================================================
-- 3. Leads: a business a contractor is talking to. Held for that contractor
--    for 30 days from when they log it, so two people do not chase one shop.
-- ============================================================
CREATE TABLE IF NOT EXISTS leads (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contractor_id  uuid REFERENCES contractors(id) ON DELETE CASCADE,      -- empty: your own lead
  business_name  text NOT NULL CHECK (length(business_name) BETWEEN 1 AND 80),
  phone          text CHECK (phone IS NULL OR phone ~ '^[0-9]{7,15}$'),
  instagram      text CHECK (instagram IS NULL OR instagram ~ '^[a-z0-9._]{1,30}$'),
  area           text CHECK (area IS NULL OR length(area) <= 60),
  notes          text CHECK (notes IS NULL OR length(notes) <= 500),
  stage          text NOT NULL DEFAULT 'new' CHECK (stage IN ('new', 'talking', 'demo', 'won', 'lost')),
  claim_ends_at  timestamptz NOT NULL DEFAULT now() + interval '30 days',
  business_id    uuid REFERENCES businesses(id) ON DELETE SET NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CHECK (phone IS NOT NULL OR instagram IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_leads_phone ON leads(phone);
CREATE INDEX IF NOT EXISTS idx_leads_instagram ON leads(instagram);
CREATE INDEX IF NOT EXISTS idx_leads_contractor ON leads(contractor_id);

-- ============================================================
-- 4. Payments from clients, each with the commission it earned, worked out
--    and saved when the payment is recorded.
-- ============================================================
CREATE TABLE IF NOT EXISTS payments (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id    uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  amount         numeric(10,2) NOT NULL CHECK (amount > 0),              -- TT$
  months         int NOT NULL CHECK (months BETWEEN 1 AND 12),
  covers_from    date NOT NULL,
  covers_to      date NOT NULL,                                          -- paid up to, not including, this day
  method         text NOT NULL DEFAULT 'bank' CHECK (method IN ('bank', 'cash', 'card', 'other')),
  note           text CHECK (note IS NULL OR length(note) <= 200),
  contractor_id  uuid REFERENCES contractors(id) ON DELETE SET NULL,
  commission     numeric(10,2) NOT NULL DEFAULT 0,
  paid_on        date NOT NULL DEFAULT current_date,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_payments_business ON payments(business_id, covers_to);
CREATE INDEX IF NOT EXISTS idx_payments_contractor ON payments(contractor_id);

-- Money you have paid out to a contractor.
CREATE TABLE IF NOT EXISTS payouts (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contractor_id  uuid NOT NULL REFERENCES contractors(id) ON DELETE CASCADE,
  amount         numeric(10,2) NOT NULL CHECK (amount > 0),
  note           text CHECK (note IS NULL OR length(note) <= 200),
  paid_on        date NOT NULL DEFAULT current_date,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_payouts_contractor ON payouts(contractor_id);

-- ============================================================
-- 5. Same lock as every other table: server code only
-- ============================================================
ALTER TABLE contractors ENABLE ROW LEVEL SECURITY;
ALTER TABLE leads       ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments    ENABLE ROW LEVEL SECURITY;
ALTER TABLE payouts     ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON contractors, leads, payments, payouts FROM anon, authenticated;
