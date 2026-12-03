-- Drop legacy persisted raw product tables replaced by ephemeral live inspection and services/merchandising
DROP TABLE IF EXISTS "catalog"."raw_product_variants" CASCADE;
DROP TABLE IF EXISTS "catalog"."raw_product_families" CASCADE;
DROP TABLE IF EXISTS "catalog"."raw_product_ingestion_runs" CASCADE;
