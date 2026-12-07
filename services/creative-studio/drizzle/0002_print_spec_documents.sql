-- Drizzle SQL migration for Spec 007 parsed print-spec documents (`creative.print_spec_documents`)
CREATE TABLE IF NOT EXISTS "creative"."print_spec_documents" (
  "id" text PRIMARY KEY NOT NULL,
  "content_hash" text NOT NULL,
  "source_filename" text NOT NULL,
  "source_mime_type" text NOT NULL,
  "page_count" integer NOT NULL DEFAULT 1,
  "source_storage_key" text NOT NULL,
  "preview_storage_key" text NOT NULL,
  "detected_areas" jsonb NOT NULL,
  "confidence" text NOT NULL,
  "parser_notes" jsonb NOT NULL,
  "idempotency_key" text,
  "request_hash" text,
  "created_by" text NOT NULL,
  "created_at" timestamp with time zone NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "print_spec_documents_idempotency_uidx"
  ON "creative"."print_spec_documents" ("idempotency_key");
