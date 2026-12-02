-- Add offer variant selection toggle to raw_product_variants
ALTER TABLE "catalog"."raw_product_variants"
  ADD COLUMN IF NOT EXISTS "is_selected_for_offers" boolean DEFAULT true NOT NULL;
