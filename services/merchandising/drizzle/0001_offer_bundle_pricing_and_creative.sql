ALTER TABLE merchandising.product_offers
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'DRAFT',
  ADD COLUMN IF NOT EXISTS pricing jsonb,
  ADD COLUMN IF NOT EXISTS creative_binding jsonb;

ALTER TABLE merchandising.product_bundles
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'DRAFT',
  ADD COLUMN IF NOT EXISTS pricing jsonb;

ALTER TABLE merchandising.product_bundle_items
  ADD COLUMN IF NOT EXISTS creative_binding jsonb;
