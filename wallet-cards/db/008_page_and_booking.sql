-- Wallet Cards: extra services. A business page (a one-page website), online
-- booking, and a Google review link for messages.
-- Run after 007_counter_devices.sql, in the same Supabase project. Safe to run more than once.

-- Plans: Pro adds booking. Which extras a business has is kept separately
-- (page_on, booking_on) so a deal can switch one on without changing the plan.
ALTER TABLE businesses DROP CONSTRAINT IF EXISTS businesses_plan_check;
ALTER TABLE businesses ADD CONSTRAINT businesses_plan_check CHECK (plan IN ('starter', 'plus', 'pro', 'founding'));

ALTER TABLE businesses ADD COLUMN IF NOT EXISTS page_on boolean NOT NULL DEFAULT false;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS booking_on boolean NOT NULL DEFAULT false;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS tagline text CHECK (tagline IS NULL OR length(tagline) <= 120);
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS about text CHECK (about IS NULL OR length(about) <= 800);
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS review_url text CHECK (review_url IS NULL OR review_url ~ '^https://');
-- Booking rules
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS booking_capacity int NOT NULL DEFAULT 1 CHECK (booking_capacity BETWEEN 1 AND 20);
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS booking_auto boolean NOT NULL DEFAULT false;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS booking_step int NOT NULL DEFAULT 30 CHECK (booking_step IN (15, 30, 60));
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS booking_lead_hours int NOT NULL DEFAULT 2 CHECK (booking_lead_hours BETWEEN 0 AND 72);
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS booking_days int NOT NULL DEFAULT 30 CHECK (booking_days BETWEEN 1 AND 120);
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS deposit_note text CHECK (deposit_note IS NULL OR length(deposit_note) <= 300);
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS payment_url text CHECK (payment_url IS NULL OR payment_url ~ '^https://');

-- What the business offers, with how long it takes and the price.
CREATE TABLE IF NOT EXISTS services (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id  uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name         text NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
  minutes      int NOT NULL CHECK (minutes BETWEEN 5 AND 600),
  price        numeric(10, 2) CHECK (price IS NULL OR price BETWEEN 0 AND 100000),
  price_from   boolean NOT NULL DEFAULT false,     -- shows "from TT$150"
  position     int NOT NULL DEFAULT 0,
  active       boolean NOT NULL DEFAULT true
);
CREATE INDEX IF NOT EXISTS services_business ON services (business_id, position);

-- Opening hours, one row per open day (0 = Sunday). No row = closed.
CREATE TABLE IF NOT EXISTS business_hours (
  business_id  uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  weekday      int NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  opens        time NOT NULL,
  closes       time NOT NULL CHECK (closes > opens),
  PRIMARY KEY (business_id, weekday)
);

CREATE TABLE IF NOT EXISTS bookings (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id    uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  service_id     uuid REFERENCES services(id) ON DELETE SET NULL,
  service_name   text NOT NULL,                    -- kept as it was when booked
  minutes        int NOT NULL CHECK (minutes BETWEEN 5 AND 600),
  customer_name  text NOT NULL CHECK (length(customer_name) BETWEEN 1 AND 60),
  phone          text NOT NULL CHECK (phone ~ '^[0-9]{7,15}$'),
  note           text CHECK (note IS NULL OR length(note) <= 300),
  starts_at      timestamptz NOT NULL,
  ends_at        timestamptz NOT NULL CHECK (ends_at > starts_at),
  status         text NOT NULL CHECK (status IN ('requested', 'confirmed', 'declined', 'cancelled', 'done', 'no_show')),
  source         text NOT NULL DEFAULT 'online' CHECK (source IN ('online', 'owner')),
  token          text NOT NULL UNIQUE,             -- the customer's own link to their booking
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bookings_business_time ON bookings (business_id, starts_at);

-- Pictures for the business page, redrawn on upload like logos.
CREATE TABLE IF NOT EXISTS business_photos (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id  uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  mime         text NOT NULL CHECK (mime IN ('image/png', 'image/webp')),
  data         bytea NOT NULL CHECK (length(data) BETWEEN 100 AND 600000),
  position     int NOT NULL DEFAULT 0,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS business_photos_business ON business_photos (business_id, position);

ALTER TABLE services ENABLE ROW LEVEL SECURITY;
ALTER TABLE business_hours ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE business_photos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON services, business_hours, bookings, business_photos FROM anon, authenticated;
