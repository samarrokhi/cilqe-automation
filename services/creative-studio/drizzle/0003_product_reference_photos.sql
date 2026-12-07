-- Drizzle SQL migration for Spec 008 product reference photos (`creative.product_reference_photos`)
CREATE TABLE IF NOT EXISTS "creative"."product_reference_photos" (
  "id" text PRIMARY KEY NOT NULL,
  "blank_family_key" text NOT NULL,
  "category" text NOT NULL,
  "view" text NOT NULL,
  "label" text NOT NULL,
  "notes" text,
  "content_hash" text NOT NULL,
  "storage_key" text NOT NULL,
  "mime_type" text NOT NULL,
  "width_px" integer NOT NULL,
  "height_px" integer NOT NULL,
  "idempotency_key" text,
  "request_hash" text,
  "created_by" text NOT NULL,
  "created_at" timestamp with time zone NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "product_reference_photos_idempotency_uidx"
  ON "creative"."product_reference_photos" ("idempotency_key");

CREATE INDEX IF NOT EXISTS "product_reference_photos_family_view_idx"
  ON "creative"."product_reference_photos" ("blank_family_key", "view");
