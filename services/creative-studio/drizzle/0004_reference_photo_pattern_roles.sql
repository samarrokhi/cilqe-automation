ALTER TABLE "creative"."product_reference_photos"
  ADD COLUMN IF NOT EXISTS "color_slug" text,
  ADD COLUMN IF NOT EXISTS "textile_pattern" text,
  ADD COLUMN IF NOT EXISTS "pattern_subtype" text,
  ADD COLUMN IF NOT EXISTS "photo_role" text NOT NULL DEFAULT 'PRODUCT_BASE';

CREATE INDEX IF NOT EXISTS "product_reference_photos_role_color_idx"
  ON "creative"."product_reference_photos" ("blank_family_key", "view", "color_slug", "photo_role");
