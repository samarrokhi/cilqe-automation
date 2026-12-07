-- Drizzle SQL migration for Spec 007 Cilqe Product Templates & template lineage on Offers/Bundles
CREATE TABLE IF NOT EXISTS "merchandising"."product_templates" (
  "id" text PRIMARY KEY NOT NULL,
  "title" text NOT NULL,
  "slug" text,
  "status" text NOT NULL DEFAULT 'DRAFT',
  "wizard_step" integer NOT NULL DEFAULT 1,
  "category" text NOT NULL DEFAULT 'uncategorized',
  "provider" text NOT NULL,
  "catalog_uid" text NOT NULL,
  "external_family_key" text NOT NULL,
  "family_name" text NOT NULL,
  "brand" text,
  "print_placement_label" text,
  "fabric_summary" text,
  "family_attributes" jsonb NOT NULL,
  "variant_axes" jsonb NOT NULL,
  "variants" jsonb NOT NULL,
  "details" jsonb NOT NULL,
  "size_guide" jsonb NOT NULL,
  "print_zones" jsonb NOT NULL,
  "studio_blank_base_ids" jsonb NOT NULL,
  "idempotency_key" text,
  "request_hash" text,
  "created_by" text NOT NULL,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "product_templates_idempotency_uidx"
  ON "merchandising"."product_templates" ("idempotency_key");

ALTER TABLE "merchandising"."product_offers"
  ADD COLUMN IF NOT EXISTS "product_template_id" text;

ALTER TABLE "merchandising"."product_bundle_items"
  ADD COLUMN IF NOT EXISTS "product_template_id" text;
