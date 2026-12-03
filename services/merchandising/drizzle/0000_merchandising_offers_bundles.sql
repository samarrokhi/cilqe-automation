-- Drizzle SQL migration for isolated `merchandising` schema
CREATE SCHEMA IF NOT EXISTS "merchandising";

CREATE TABLE IF NOT EXISTS "merchandising"."product_offers" (
  "id" text PRIMARY KEY NOT NULL,
  "title" text NOT NULL,
  "provider" text NOT NULL,
  "catalog_uid" text NOT NULL,
  "external_family_key" text NOT NULL,
  "country" text NOT NULL,
  "currency" text NOT NULL,
  "family_name" text NOT NULL,
  "brand" text,
  "print_placement_label" text,
  "fabric_summary" text,
  "family_attributes" jsonb NOT NULL,
  "variant_axes" jsonb NOT NULL,
  "variants" jsonb NOT NULL,
  "created_by" text NOT NULL,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL
);

CREATE TABLE IF NOT EXISTS "merchandising"."product_bundles" (
  "id" text PRIMARY KEY NOT NULL,
  "title" text NOT NULL,
  "country" text NOT NULL,
  "currency" text NOT NULL,
  "created_by" text NOT NULL,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL
);

CREATE TABLE IF NOT EXISTS "merchandising"."product_bundle_items" (
  "id" text PRIMARY KEY NOT NULL,
  "bundle_id" text NOT NULL REFERENCES "merchandising"."product_bundles"("id") ON DELETE CASCADE,
  "position" integer NOT NULL,
  "label" text NOT NULL,
  "quantity" integer NOT NULL,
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
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL
);

CREATE INDEX IF NOT EXISTS "product_bundle_items_bundle_pos_idx"
  ON "merchandising"."product_bundle_items" ("bundle_id", "position");
