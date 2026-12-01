# `catalog-templates` Service Rules

Bounded context for Step 1 of Pipeline A: provider-agnostic blank POD templates (`BlankTemplate`, `TemplateVariant`, `BlankTemplateRevision`), print-area coordinate specifications, multi-market pricing, preview asset mirroring, and Gelato catalog ingestion.

## Domain Invariants
- **INV-PRINT-01 / INV-PRINT-02:** All `PrintCoordinates` MUST require `minDpi >= 300`, positive dimensions (`widthInches`, `heightInches`), non-empty `placeholderName`, non-negative offsets, and safe margins strictly smaller than half the printable width/height.
- **INV-CAT-01:** Every material change appends an immutable `BlankTemplateRevision` with canonical `contentHash` and `diffSummary`; no-op re-ingestion leaves `version` unchanged.
- Breaking print changes (`variantsRemoved`, shrunk print area, or removed `placeholderName`) auto-demote `ACTIVE` templates to `NEEDS_REVIEW`.
- `'uncategorized'` templates cannot transition to `ACTIVE` until an operator assigns a valid category.
- **INV-SAFE-02:** All ingestion runs, DB locks, storage keys, and events are namespaced by `provider`.

## Clean Architecture & DDD Boundaries
- `src/domain/` is pure TypeScript — zero imports from Fastify, Drizzle, `pg`, `@aws-sdk`, `@temporalio`, `node:fs`, or Gelato DTOs.
- `src/infrastructure/adapters/gelato/` is the sole Anti-Corruption Layer translating raw Gelato Ecommerce Templates & Prices responses.
- `src/infrastructure/adapters/storage/` is the sole place allowed to import `@aws-sdk/client-s3`.
- Persistence owns PostgreSQL schema `catalog` exclusively (`pgSchema('catalog')`). No cross-schema SQL joins or foreign keys.
- HTTP endpoints enforce `@cilqe/auth` JWT verification & RBAC and validate payloads via `@cilqe/generated-types`.

## Verification
- Pure domain & service tests: `pnpm --filter @cilqe/catalog-templates test`
- Architecture check: `pnpm arch:check`
