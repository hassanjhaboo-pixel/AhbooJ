-- Wallet Cards, step 5: WhatsApp messages.
-- Run after 002_accounts.sql, in the same Supabase project. Safe to run more than once.

-- The owner's own wording for each message. Empty means the default wording.
ALTER TABLE programs ADD COLUMN IF NOT EXISTS msg_rebook    text CHECK (msg_rebook    IS NULL OR length(msg_rebook)    <= 700);
ALTER TABLE programs ADD COLUMN IF NOT EXISTS msg_aftercare text CHECK (msg_aftercare IS NULL OR length(msg_aftercare) <= 700);
ALTER TABLE programs ADD COLUMN IF NOT EXISTS msg_winback   text CHECK (msg_winback   IS NULL OR length(msg_winback)   <= 700);

-- Each time someone taps a send button. The app opens WhatsApp with the message
-- typed in; it cannot see whether they then pressed send, so this records the tap.
CREATE TABLE IF NOT EXISTS messages_sent (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id  uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  customer_id  uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  kind         text NOT NULL CHECK (kind IN ('rebook', 'aftercare', 'winback')),
  sent_by      text,              -- the owner's name or the staff member's
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_messages_customer ON messages_sent(customer_id, created_at DESC);

-- Same lock as before: server code only.
ALTER TABLE messages_sent ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON messages_sent FROM anon, authenticated;
