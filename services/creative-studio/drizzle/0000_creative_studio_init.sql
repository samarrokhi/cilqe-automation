CREATE SCHEMA IF NOT EXISTS creative;

CREATE TABLE IF NOT EXISTS creative.artwork_packages (
  id text PRIMARY KEY,
  title text NOT NULL,
  content_hash text NOT NULL,
  storage_key text NOT NULL,
  thumbnail_key text NOT NULL,
  mime_type text NOT NULL,
  width_px integer NOT NULL,
  height_px integer NOT NULL,
  has_alpha integer NOT NULL,
  color_space text NOT NULL,
  file_size_bytes integer NOT NULL,
  compatible_profile_ids jsonb NOT NULL,
  preflight_checks jsonb NOT NULL,
  idempotency_key text,
  request_hash text,
  uploaded_by text NOT NULL,
  created_at timestamptz NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS artwork_packages_idempotency_uidx
  ON creative.artwork_packages (idempotency_key);

CREATE TABLE IF NOT EXISTS creative.mockup_render_jobs (
  job_id text PRIMARY KEY,
  workflow_id text NOT NULL,
  idempotency_key text NOT NULL,
  request_hash text NOT NULL,
  target_type text NOT NULL,
  target_id text NOT NULL,
  status text NOT NULL,
  requested_by text NOT NULL,
  payload jsonb NOT NULL,
  items jsonb NOT NULL,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS mockup_render_jobs_idempotency_uidx
  ON creative.mockup_render_jobs (idempotency_key);

CREATE TABLE IF NOT EXISTS creative.mockup_assets (
  id text PRIMARY KEY,
  job_id text NOT NULL REFERENCES creative.mockup_render_jobs (job_id) ON DELETE CASCADE,
  kind text NOT NULL,
  scene_preset text,
  color_hex text NOT NULL,
  view text NOT NULL,
  content_hash text NOT NULL,
  storage_key text NOT NULL,
  mime_type text NOT NULL,
  width_px integer NOT NULL,
  height_px integer NOT NULL,
  offer_id text,
  bundle_item_id text,
  artwork_package_id text NOT NULL,
  created_at timestamptz NOT NULL
);
