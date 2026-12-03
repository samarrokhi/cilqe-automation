# `creative-studio` Service Rules

Bounded context for Stage 2 of Pipeline A: internal `PrintProfile` registry, 300+ DPI / DTG-alpha artwork pre-flight validation (`ArtworkPackage`), content-addressed MinIO/S3 asset storage (`INV-CREATIVE-01`), deterministic 2D studio compositing (`sharp`), and optional Gemini AI lifestyle mockup generation (`@google/genai`).

## Domain Invariants
- **INV-PRINT-01 / INV-PRINT-02:** All artwork uploads are validated against target `PrintProfile` minimum pixel dimensions (`widthInches * 300` x `heightInches * 300`), safe/bleed bounds, and alpha-channel transparency (`requireAlpha: true`) for DTG apparel (`t-shirt`, `hoodie`, `tote`).
- **INV-CREATIVE-01:** `ArtworkPackage` and `MockupAsset` binaries are stored immutably in MinIO/S3 keyed by SHA-256 `contentHash`.
- **INV-SAFE-01 / INV-SAFE-02:** `PROVIDER_MODE=mock` performs zero outbound calls to Gemini; `sandbox`/`live` requires `GEMINI_API_KEY`. Artwork uploads and mockup render jobs enforce `Idempotency-Key` + `requestHash` (`409` on mismatch).

## Clean Architecture & DDD Boundaries
- `src/domain/` is pure TypeScript — zero imports from Fastify, Drizzle, `pg`, `@aws-sdk`, `@temporalio`, `sharp`, `@google/genai`, or `node:fs`.
- `src/infrastructure/adapters/imaging/` is the sole place allowed to import `sharp`.
- `src/infrastructure/adapters/gemini/` is the sole place allowed to import `@google/genai`.
- `src/infrastructure/adapters/storage/` is the sole place allowed to import `@aws-sdk/client-s3`.
- Persistence owns PostgreSQL schema `creative` exclusively (`pgSchema('creative')`).
- HTTP endpoints enforce `@cilqe/auth` JWT verification & RBAC (`viewer`+ read/stream, `operator`+ upload/render/delete) and validate payloads via `@cilqe/generated-types`.

## Verification
- Pure domain & service tests: `pnpm --filter @cilqe/creative-studio test`
- Architecture check: `pnpm arch:check`
