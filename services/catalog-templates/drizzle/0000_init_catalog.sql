-- Drizzle SQL migration for isolated `catalog` schema
CREATE SCHEMA IF NOT EXISTS "catalog";

CREATE TABLE IF NOT EXISTS "catalog"."blank_templates" (
  "id" text PRIMARY KEY NOT NULL,
  "provider" text NOT NULL,
  "external_template_id" text NOT NULL,
  "version" integer NOT NULL,
  "content_hash" text NOT NULL,
  "name" text NOT NULL,
  "category" text NOT NULL,
  "status" text NOT NULL,
  "preview_asset" jsonb,
  "last_synced_at" timestamp with time zone NOT NULL,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "blank_templates_provider_ext_uidx"
  ON "catalog"."blank_templates" ("provider", "external_template_id");

CREATE TABLE IF NOT EXISTS "catalog"."blank_template_variants" (
  "id" text PRIMARY KEY NOT NULL,
  "template_id" text NOT NULL REFERENCES "catalog"."blank_templates"("id") ON DELETE CASCADE,
  "external_variant_id" text NOT NULL,
  "external_product_uid" text NOT NULL,
  "status" text NOT NULL,
  "title" text NOT NULL,
  "options" jsonb NOT NULL,
  "prices" jsonb NOT NULL,
  "print_areas" jsonb NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "blank_template_variants_tpl_ext_uidx"
  ON "catalog"."blank_template_variants" ("template_id", "external_variant_id");

CREATE TABLE IF NOT EXISTS "catalog"."blank_template_revisions" (
  "id" text PRIMARY KEY NOT NULL,
  "template_id" text NOT NULL REFERENCES "catalog"."blank_templates"("id") ON DELETE CASCADE,
  "version" integer NOT NULL,
  "change_source" text NOT NULL,
  "actor_id" text,
  "run_id" text,
  "content_hash" text NOT NULL,
  "breaking_print_change" boolean DEFAULT false NOT NULL,
  "diff_summary" jsonb NOT NULL,
  "snapshot" jsonb NOT NULL,
  "created_at" timestamp with time zone NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "blank_template_revisions_tpl_ver_uidx"
  ON "catalog"."blank_template_revisions" ("template_id", "version");

CREATE TABLE IF NOT EXISTS "catalog"."template_ingestion_runs" (
  "run_id" text PRIMARY KEY NOT NULL,
  "workflow_id" text NOT NULL,
  "provider" text NOT NULL,
  "idempotency_key" text NOT NULL,
  "request_hash" text NOT NULL,
  "requested_by" text NOT NULL,
  "country" text NOT NULL,
  "currency" text NOT NULL,
  "status" text NOT NULL,
  "requested_template_ids" jsonb NOT NULL,
  "item_results" jsonb NOT NULL,
  "overwrite_placement_overrides" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "template_ingestion_runs_provider_idem_uidx"
  ON "catalog"."template_ingestion_runs" ("provider", "idempotency_key");
