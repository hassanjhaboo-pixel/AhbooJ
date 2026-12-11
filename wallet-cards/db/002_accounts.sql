-- Wallet Cards, step 3: logins, staff PINs and the counter.
-- Run after 001_core.sql, in the same Supabase project. Safe to run more than once.
--
-- The app keeps its own logins. Passwords and PINs are stored only as scrypt
-- hashes; sessions and invite links are stored only as SHA-256 hashes of the
-- random token, so a copy of the database does not let anyone log in.

-- ============================================================
-- 1. Accounts: you (operator) and each business owner
-- ============================================================
CREATE TABLE IF NOT EXISTS accounts (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role           text NOT NULL CHECK (role IN ('operator', 'owner')),
  business_id    uuid REFERENCES businesses(id) ON DELETE CASCADE,  -- set for owners only
  name           text NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
  phone          text NOT NULL UNIQUE CHECK (phone ~ '^[0-9]{7,15}$'),  -- WhatsApp number, used to log in
  password_hash  text,                                              -- empty until the invite is used
  created_at     timestamptz NOT NULL DEFAULT now(),
  CHECK ((role = 'operator') = (business_id IS NULL))
);

-- A login: the cookie holds a random token, this table holds its hash.
CREATE TABLE IF NOT EXISTS sessions (
  token_hash   text PRIMARY KEY,
  account_id   uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  created_at   timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_account ON sessions(account_id);

-- One-time links to set or reset a password, sent over WhatsApp.
CREATE TABLE IF NOT EXISTS invites (
  token_hash   text PRIMARY KEY,
  account_id   uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  created_at   timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL,
  used_at      timestamptz
);
CREATE INDEX IF NOT EXISTS idx_invites_account ON invites(account_id);

-- ============================================================
-- 2. Staff: a name and a PIN for the counter screen
-- ============================================================
CREATE TABLE IF NOT EXISTS staff (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id  uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  label        text NOT NULL CHECK (length(label) BETWEEN 1 AND 30),  -- shown on each stamp, e.g. 'Kay'
  pin_hash     text NOT NULL,
  active       boolean NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_staff_business ON staff(business_id);

CREATE TABLE IF NOT EXISTS staff_sessions (
  token_hash   text PRIMARY KEY,
  staff_id     uuid NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  business_id  uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  expires_at   timestamptz NOT NULL
);

-- ============================================================
-- 3. Too many wrong passwords or PINs: pause that login for a while
-- ============================================================
CREATE TABLE IF NOT EXISTS login_throttle (
  key           text PRIMARY KEY,          -- e.g. 'login:18685551234' or 'pin:<business id>'
  failures      integer NOT NULL DEFAULT 0,
  locked_until  timestamptz,
  updated_at    timestamptz NOT NULL DEFAULT now()
);

-- ============================================================
-- 4. Card events made by one tap share a batch, so Undo removes all of
--    them together (a stamp plus the surprise or referral stamps it set off).
-- ============================================================
ALTER TABLE card_events ADD COLUMN IF NOT EXISTS batch uuid;
CREATE INDEX IF NOT EXISTS idx_events_batch ON card_events(batch);

-- ============================================================
-- 5. Same lock as step 1: server code only
-- ============================================================
ALTER TABLE accounts       ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions       ENABLE ROW LEVEL SECURITY;
ALTER TABLE invites        ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff          ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE login_throttle ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON accounts, sessions, invites, staff, staff_sessions, login_throttle FROM anon, authenticated;
