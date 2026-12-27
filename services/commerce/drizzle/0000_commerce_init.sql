CREATE SCHEMA IF NOT EXISTS commerce;

CREATE TABLE IF NOT EXISTS commerce.publish_jobs (
  job_id text PRIMARY KEY,
  workflow_id text NOT NULL,
  provider text NOT NULL DEFAULT 'shopify',
  idempotency_key text NOT NULL,
  request_hash text NOT NULL,
  offer_id text NOT NULL,
  product_draft_id text NOT NULL,
  review_id text NOT NULL,
  review_version integer NOT NULL,
  content_hash text NOT NULL,
  target_status text NOT NULL,
  provider_mode text NOT NULL,
  dry_run boolean NOT NULL DEFAULT true,
  status text NOT NULL,
  receipt_id text,
  error_code text,
  error_message text,
  requested_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_commerce_publish_jobs_provider_idempotency UNIQUE (provider, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_commerce_publish_jobs_offer_id
  ON commerce.publish_jobs (offer_id);

CREATE TABLE IF NOT EXISTS commerce.publish_receipts (
  id text PRIMARY KEY,
  job_id text NOT NULL REFERENCES commerce.publish_jobs(job_id) ON DELETE CASCADE,
  provider text NOT NULL DEFAULT 'shopify',
  provider_mode text NOT NULL,
  dry_run boolean NOT NULL DEFAULT true,
  shopify_store_domain text NOT NULL,
  shopify_product_id text NOT NULL,
  shopify_admin_url text NOT NULL,
  handle text NOT NULL,
  status text NOT NULL,
  target_status text NOT NULL,
  offer_id text NOT NULL,
  product_draft_id text NOT NULL,
  review_id text NOT NULL,
  review_version integer NOT NULL,
  content_hash text NOT NULL,
  idempotency_key text NOT NULL,
  uploaded_media_count integer NOT NULL DEFAULT 0,
  variant_count integer NOT NULL,
  published_by text NOT NULL,
  published_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_commerce_publish_receipts_offer_id
  ON commerce.publish_receipts (offer_id);

CREATE TABLE IF NOT EXISTS commerce.shopify_variant_bindings (
  id text PRIMARY KEY,
  shopify_store_domain text NOT NULL,
  shopify_product_id text NOT NULL,
  shopify_variant_id text NOT NULL,
  sku text NOT NULL,
  offer_id text NOT NULL,
  product_draft_id text NOT NULL,
  external_product_uid text NOT NULL,
  placements_json text NOT NULL,
  artwork_content_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_commerce_variant_bindings_offer_uid UNIQUE (shopify_store_domain, offer_id, external_product_uid)
);

CREATE INDEX IF NOT EXISTS idx_commerce_variant_bindings_product_id
  ON commerce.shopify_variant_bindings (shopify_product_id);
