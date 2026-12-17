-- Drizzle SQL migration for Spec 011 sample verification ledger and publishing eligibility gates (`merchandising`)
CREATE TABLE IF NOT EXISTS "merchandising"."template_sample_verifications" (
  "id" text PRIMARY KEY NOT NULL,
  "product_template_id" text NOT NULL REFERENCES "merchandising"."product_templates"("id") ON DELETE CASCADE,
  "placement" text NOT NULL,
  "sample_order_ref" text,
  "measured_width_inches" double precision NOT NULL,
  "measured_height_inches" double precision NOT NULL,
  "top_offset_inches" double precision,
  "horizontal_drift_mm" double precision,
  "bleed_observed_mm" double precision,
  "sample_photo_reference_id" text,
  "notes" text,
  "idempotency_key" text,
  "request_hash" text,
  "verified_by" text NOT NULL,
  "verified_at" timestamp with time zone NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "template_sample_verifications_idempotency_uidx"
  ON "merchandising"."template_sample_verifications" ("idempotency_key");

CREATE INDEX IF NOT EXISTS "template_sample_verifications_template_idx"
  ON "merchandising"."template_sample_verifications" ("product_template_id", "verified_at");

ALTER TABLE "merchandising"."product_templates"
  ADD COLUMN IF NOT EXISTS "publishing_eligibility" text NOT NULL DEFAULT 'LIVE_READY',
  ADD COLUMN IF NOT EXISTS "unverified_print_spec_warnings" jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS "admin_spec_override" jsonb;

ALTER TABLE "merchandising"."product_offers"
  ADD COLUMN IF NOT EXISTS "publishing_eligibility" text NOT NULL DEFAULT 'LIVE_READY',
  ADD COLUMN IF NOT EXISTS "unverified_print_spec_warnings" jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS "admin_spec_override" jsonb;

ALTER TABLE "merchandising"."product_bundles"
  ADD COLUMN IF NOT EXISTS "publishing_eligibility" text NOT NULL DEFAULT 'LIVE_READY',
  ADD COLUMN IF NOT EXISTS "unverified_print_spec_warnings" jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS "admin_spec_override" jsonb;

ALTER TABLE "merchandising"."product_bundle_items"
  ADD COLUMN IF NOT EXISTS "publishing_eligibility" text NOT NULL DEFAULT 'LIVE_READY',
  ADD COLUMN IF NOT EXISTS "unverified_print_spec_warnings" jsonb NOT NULL DEFAULT '[]'::jsonb;
