-- Wallet Cards: Google Wallet passes.
-- Run after 008_page_and_booking.sql, in the same Supabase project. Safe to run more than once.

-- When a customer first added their card to Google Wallet. Only these
-- customers' passes are updated after a stamp, so nobody else costs an API call.
ALTER TABLE customers ADD COLUMN IF NOT EXISTS google_wallet_at timestamptz;
CREATE INDEX IF NOT EXISTS customers_google_wallet ON customers (business_id) WHERE google_wallet_at IS NOT NULL;
