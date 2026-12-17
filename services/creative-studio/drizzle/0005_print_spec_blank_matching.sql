-- Drizzle SQL migration for Spec 011 blank-matching metadata on parsed print-spec documents (`creative.print_spec_documents`)
ALTER TABLE "creative"."print_spec_documents"
  ADD COLUMN IF NOT EXISTS "category" text,
  ADD COLUMN IF NOT EXISTS "manufacturer" text,
  ADD COLUMN IF NOT EXISTS "manufacturer_sku" text,
  ADD COLUMN IF NOT EXISTS "catalog_uid" text,
  ADD COLUMN IF NOT EXISTS "blank_family_key" text;

CREATE INDEX IF NOT EXISTS "print_spec_documents_blank_matching_idx"
  ON "creative"."print_spec_documents" ("category", "manufacturer", "manufacturer_sku");
