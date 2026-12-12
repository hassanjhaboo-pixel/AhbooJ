-- 011: the rest of the simulator's perks.
-- Birthday treats, streak and comeback bonuses, a second-visit bonus, card
-- anniversaries, a partner perk, time-limited offers (which the operator can
-- suggest and the owner approves), prepaid packages and store credit.
-- Every new table is server only, like the rest.

-- ============================================================
-- 1. Program switches. Each one is off until the owner sets it.
-- ============================================================
ALTER TABLE programs ADD COLUMN IF NOT EXISTS birthday_treat text CHECK (birthday_treat IS NULL OR length(birthday_treat) BETWEEN 1 AND 60);
ALTER TABLE programs ADD COLUMN IF NOT EXISTS streak_days    integer CHECK (streak_days IS NULL OR streak_days BETWEEN 3 AND 90);
ALTER TABLE programs ADD COLUMN IF NOT EXISTS comeback_bonus integer NOT NULL DEFAULT 0 CHECK (comeback_bonus BETWEEN 0 AND 3);
ALTER TABLE programs ADD COLUMN IF NOT EXISTS second_bonus   integer NOT NULL DEFAULT 0 CHECK (second_bonus BETWEEN 0 AND 2);
ALTER TABLE programs ADD COLUMN IF NOT EXISTS partner_perk   text CHECK (partner_perk IS NULL OR length(partner_perk) BETWEEN 1 AND 100);
ALTER TABLE programs ADD COLUMN IF NOT EXISTS packages_on    boolean NOT NULL DEFAULT false;
ALTER TABLE programs ADD COLUMN IF NOT EXISTS credit_on      boolean NOT NULL DEFAULT false;
ALTER TABLE programs ADD COLUMN IF NOT EXISTS msg_birthday    text CHECK (msg_birthday    IS NULL OR length(msg_birthday)    <= 700);
ALTER TABLE programs ADD COLUMN IF NOT EXISTS msg_anniversary text CHECK (msg_anniversary IS NULL OR length(msg_anniversary) <= 700);
ALTER TABLE programs ADD COLUMN IF NOT EXISTS msg_second      text CHECK (msg_second      IS NULL OR length(msg_second)      <= 700);

-- ============================================================
-- 2. Offers: a time-limited reason to come in.
--    status: suggested (the operator proposed it, waiting for the owner),
--    live (approved or made by the owner), declined, stopped.
--    Whether a live offer is running today comes from its dates and days.
-- ============================================================
CREATE TABLE IF NOT EXISTS offers (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id   uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  title         text NOT NULL CHECK (length(title) BETWEEN 1 AND 60),
  details       text CHECK (details IS NULL OR length(details) <= 200),
  treat         text CHECK (treat IS NULL OR length(treat) BETWEEN 1 AND 60),   -- a one-time treat per customer
  bonus_stamps  integer NOT NULL DEFAULT 0 CHECK (bonus_stamps BETWEEN 0 AND 2), -- extra stamps on visits while it runs
  weekdays      text CHECK (weekdays IS NULL OR weekdays ~ '^[0-6]{1,7}$'),     -- 0 Sunday to 6 Saturday; empty means every day
  starts_on     date NOT NULL,
  ends_on       date NOT NULL,
  audience      text NOT NULL DEFAULT 'all' CHECK (audience IN ('all', 'due', 'quiet', 'once')),
  message       text CHECK (message IS NULL OR length(message) <= 700),
  status        text NOT NULL DEFAULT 'live' CHECK (status IN ('suggested', 'live', 'declined', 'stopped')),
  created_by    text NOT NULL DEFAULT 'owner' CHECK (created_by IN ('owner', 'operator')),
  note          text CHECK (note IS NULL OR length(note) <= 300),               -- the operator's reason, for the owner
  created_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_on >= starts_on),
  CHECK (ends_on <= starts_on + 120),
  CHECK (treat IS NOT NULL OR bonus_stamps > 0)
);
CREATE INDEX IF NOT EXISTS idx_offers_business ON offers(business_id, status, ends_on);

-- ============================================================
-- 3. New card events. offer_id ties a bonus or a treat to its offer.
-- ============================================================
ALTER TABLE card_events DROP CONSTRAINT IF EXISTS card_events_kind_check;
ALTER TABLE card_events ADD CONSTRAINT card_events_kind_check CHECK (kind IN (
  'join_bonus', 'stamp', 'referral_bonus', 'surprise', 'redeem', 'mid_used', 'void',
  'streak', 'comeback', 'second_bonus', 'birthday_used', 'offer_bonus', 'offer_used'));
ALTER TABLE card_events ADD COLUMN IF NOT EXISTS offer_id uuid REFERENCES offers(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_events_customer_kind ON card_events(customer_id, kind, created_at);

-- ============================================================
-- 4. Messages: birthday, anniversary, second visit, and offers.
-- ============================================================
ALTER TABLE messages_sent DROP CONSTRAINT IF EXISTS messages_sent_kind_check;
ALTER TABLE messages_sent ADD CONSTRAINT messages_sent_kind_check CHECK (kind IN (
  'rebook', 'aftercare', 'winback', 'followup', 'birthday', 'anniversary', 'second', 'offer'));
ALTER TABLE messages_sent ADD COLUMN IF NOT EXISTS offer_id uuid REFERENCES offers(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_messages_offer ON messages_sent(offer_id) WHERE offer_id IS NOT NULL;

-- ============================================================
-- 5. Prepaid packages and store credit: a ledger, like stamps.
--    sessions and amount are signed: a sale or top-up is positive, a use negative.
--    A mistake is undone with a 'void' row that points at the entry it cancels.
-- ============================================================
CREATE TABLE IF NOT EXISTS balance_events (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id  uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  customer_id  uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  kind         text NOT NULL CHECK (kind IN ('package_sold', 'session_used', 'credit_added', 'credit_used', 'void')),
  sessions     integer NOT NULL DEFAULT 0 CHECK (sessions BETWEEN -50 AND 50),
  amount       numeric(10,2) NOT NULL DEFAULT 0 CHECK (amount BETWEEN -100000 AND 100000),
  label        text CHECK (label IS NULL OR length(label) <= 60),     -- e.g. "6 gel fills"
  voids_event  uuid UNIQUE REFERENCES balance_events(id),
  staff_label  text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  CHECK ((kind = 'void') = (voids_event IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_balance_customer ON balance_events(customer_id, created_at DESC);

ALTER TABLE offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE balance_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON offers, balance_events FROM anon, authenticated;
