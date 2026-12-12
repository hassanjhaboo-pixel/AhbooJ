-- 012: change logs for the operator console.
-- Every change to a client's setup (card, perks, messages, page, services,
-- booking rules, staff, counters, offers, plan and money) is written down with
-- who made it and when, by comparing the setup with the last one seen.
-- System changes (releases, deploys, the operator's own system-wide actions)
-- go in the same log with no business. Server only, like every other table.

-- The last setup seen for each client, as label/value pairs.
CREATE TABLE IF NOT EXISTS setup_snapshots (
  business_id     uuid PRIMARY KEY REFERENCES businesses(id) ON DELETE CASCADE,
  data            jsonb NOT NULL,
  taken_at        timestamptz NOT NULL DEFAULT now(),
  tracking_since  timestamptz NOT NULL DEFAULT now()
);

-- One row per thing that changed. Rows from one save share a batch.
CREATE TABLE IF NOT EXISTS change_log (
  id           bigserial PRIMARY KEY,
  business_id  uuid REFERENCES businesses(id) ON DELETE CASCADE,   -- null: a system change
  batch        uuid NOT NULL,
  actor_role   text NOT NULL CHECK (actor_role IN ('operator', 'owner', 'counter', 'outside', 'system')),
  actor_name   text CHECK (actor_name IS NULL OR length(actor_name) <= 80),
  area         text NOT NULL CHECK (length(area) BETWEEN 1 AND 40),
  item_key     text CHECK (item_key IS NULL OR length(item_key) <= 80),
  label        text NOT NULL CHECK (length(label) BETWEEN 1 AND 160),
  before       text CHECK (before IS NULL OR length(before) <= 800),
  after        text CHECK (after IS NULL OR length(after) <= 800),
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_change_log_time ON change_log (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_change_log_business ON change_log (business_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_change_log_item ON change_log (business_id, item_key, created_at DESC);

-- Each version of the app that has gone live, noted the first time the console sees it.
CREATE TABLE IF NOT EXISTS system_versions (
  sha            text PRIMARY KEY CHECK (sha ~ '^[0-9a-f]{7,40}$'),
  message        text CHECK (message IS NULL OR length(message) <= 2000),
  built_at       timestamptz,
  first_seen_at  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE setup_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE change_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_versions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON setup_snapshots, change_log, system_versions FROM anon, authenticated;
REVOKE ALL ON SEQUENCE change_log_id_seq FROM anon, authenticated;
