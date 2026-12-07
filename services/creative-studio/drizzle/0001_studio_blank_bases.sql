ALTER TABLE creative.artwork_packages
  ADD COLUMN IF NOT EXISTS opaque_background_warning integer;

CREATE TABLE IF NOT EXISTS creative.studio_blank_bases (
  id text PRIMARY KEY,
  blank_family_key text,
  category text NOT NULL,
  view text NOT NULL,
  title text NOT NULL,
  textile_pattern text NOT NULL,
  color_slug text,
  tint_mode text NOT NULL,
  content_hash text NOT NULL,
  asset_pack_keys jsonb NOT NULL,
  geometry_calibration jsonb NOT NULL,
  print_zone jsonb NOT NULL,
  output_size_px integer NOT NULL,
  calibration_version integer NOT NULL DEFAULT 1,
  is_active integer NOT NULL DEFAULT 1,
  idempotency_key text,
  request_hash text,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS studio_blank_bases_idempotency_uidx
  ON creative.studio_blank_bases (idempotency_key);

CREATE INDEX IF NOT EXISTS studio_blank_bases_lookup_idx
  ON creative.studio_blank_bases (blank_family_key, view, textile_pattern, color_slug);
