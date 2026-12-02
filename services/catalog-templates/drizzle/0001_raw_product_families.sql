-- Drizzle SQL migration for raw product families and runs in `catalog` schema
CREATE SCHEMA IF NOT EXISTS "catalog";

CREATE TABLE IF NOT EXISTS "catalog"."raw_product_families" (
  "id" text PRIMARY KEY NOT NULL,
  "provider" text NOT NULL,
  "external_family_key" text NOT NULL,
  "catalog_uid" text NOT NULL,
  "name" text NOT NULL,
  "category" text NOT NULL,
  "status" text NOT NULL,
  "version" integer NOT NULL,
  "content_hash" text NOT NULL,
  "family_attributes" jsonb NOT NULL,
  "variant_axes" jsonb NOT NULL,
  "last_synced_at" timestamp with time zone NOT NULL,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "raw_product_families_provider_ext_uidx"
  ON "catalog"."raw_product_families" ("provider", "external_family_key");

CREATE TABLE IF NOT EXISTS "catalog"."raw_product_variants" (
  "id" text PRIMARY KEY NOT NULL,
  "family_id" text NOT NULL REFERENCES "catalog"."raw_product_families"("id") ON DELETE CASCADE,
  "external_product_uid" text NOT NULL,
  "status" text NOT NULL,
  "title" text NOT NULL,
  "options" jsonb NOT NULL,
  "color_hex" text,
  "weight_grams" integer,
  "dimensions" jsonb NOT NULL,
  "is_printable" boolean,
  "is_stockable" boolean,
  "supported_countries" jsonb NOT NULL,
  "not_supported_countries" jsonb NOT NULL,
  "prices" jsonb NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "raw_product_variants_family_uid_uidx"
  ON "catalog"."raw_product_variants" ("family_id", "external_product_uid");

CREATE TABLE IF NOT EXISTS "catalog"."raw_product_ingestion_runs" (
  "run_id" text PRIMARY KEY NOT NULL,
  "workflow_id" text NOT NULL,
  "provider" text NOT NULL,
  "mode" text NOT NULL,
  "idempotency_key" text NOT NULL,
  "request_hash" text NOT NULL,
  "requested_by" text NOT NULL,
  "country" text NOT NULL,
  "currency" text NOT NULL,
  "status" text NOT NULL,
  "item_results" jsonb NOT NULL,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "raw_product_runs_provider_idem_uidx"
  ON "catalog"."raw_product_ingestion_runs" ("provider", "idempotency_key");
