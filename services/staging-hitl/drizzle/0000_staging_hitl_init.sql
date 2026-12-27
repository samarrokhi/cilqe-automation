CREATE SCHEMA IF NOT EXISTS hitl;

CREATE TABLE IF NOT EXISTS hitl.product_drafts (
  id text PRIMARY KEY,
  offer_id text NOT NULL,
  product_template_id text,
  version integer NOT NULL DEFAULT 1,
  content_hash text NOT NULL,
  review_id text NOT NULL,
  review_status text NOT NULL DEFAULT 'PENDING_REVIEW',
  title text NOT NULL,
  listing_copy_json jsonb NOT NULL,
  country text NOT NULL,
  currency text NOT NULL,
  family_name text,
  brand text,
  variants_json jsonb NOT NULL,
  pricing_json jsonb NOT NULL,
  margin_summary_json jsonb NOT NULL,
  creative_binding_json jsonb NOT NULL,
  publishing_eligibility text NOT NULL,
  unverified_warnings_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  sku_prefix text NOT NULL,
  seo_warnings_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  idempotency_key text UNIQUE,
  request_hash text,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_hitl_product_drafts_offer_id
  ON hitl.product_drafts (offer_id);

CREATE TABLE IF NOT EXISTS hitl.review_items (
  review_id text PRIMARY KEY,
  draft_id text NOT NULL REFERENCES hitl.product_drafts(id) ON DELETE CASCADE,
  offer_id text NOT NULL,
  title text NOT NULL,
  current_version integer NOT NULL DEFAULT 1,
  current_content_hash text NOT NULL,
  status text NOT NULL DEFAULT 'PENDING_REVIEW',
  triage_priority integer NOT NULL,
  publishing_eligibility text NOT NULL,
  min_margin_bps integer NOT NULL,
  submitted_by text NOT NULL,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_hitl_review_items_triage
  ON hitl.review_items (triage_priority ASC, submitted_at ASC);

CREATE TABLE IF NOT EXISTS hitl.review_decisions (
  id text PRIMARY KEY,
  review_id text NOT NULL REFERENCES hitl.review_items(review_id) ON DELETE CASCADE,
  version integer NOT NULL,
  content_hash text NOT NULL,
  decision text NOT NULL,
  source text NOT NULL DEFAULT 'DASHBOARD',
  reason_codes_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  notes text,
  reviewer_id text NOT NULL,
  reviewer_roles_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  dwell_ms integer,
  decided_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_hitl_review_decisions_review_id
  ON hitl.review_decisions (review_id, decided_at DESC);
