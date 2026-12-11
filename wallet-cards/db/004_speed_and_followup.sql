-- Wallet Cards: faster card totals, a follow-up message, and last login times.
-- Run after 003_messages.sql, in the same Supabase project. Safe to run more than once.

-- ============================================================
-- 1. Card totals, worked out one customer at a time.
--    The first version added up every customer in every business before
--    picking one, which slowed to minutes once a shop had thousands of stamps.
--    Same columns and same answers, now using the existing index.
-- ============================================================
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
-- 2. A fourth message: a follow-up a few days after a visit.
-- ============================================================
ALTER TABLE programs ADD COLUMN IF NOT EXISTS msg_followup text CHECK (msg_followup IS NULL OR length(msg_followup) <= 700);
ALTER TABLE messages_sent DROP CONSTRAINT IF EXISTS messages_sent_kind_check;
ALTER TABLE messages_sent ADD CONSTRAINT messages_sent_kind_check CHECK (kind IN ('rebook', 'aftercare', 'winback', 'followup'));

-- ============================================================
-- 3. When each login was last used, for the operator console.
-- ============================================================
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS last_login_at timestamptz;

REVOKE ALL ON customer_state FROM anon, authenticated;
