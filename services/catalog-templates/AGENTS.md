# `catalog-templates` Service Rules

Bounded context for Step 1 of Pipeline A: blank POD templates, print-area coordinate specifications, and Gelato catalog product mappings.

## Domain Invariants
- All `PrintArea` definitions MUST require `minDpi >= 300` (`PrintDpi` in `@cilqe/domain-primitives`).
- `PrintCoordinates` must have positive dimensions (`widthInches`, `heightInches`), non-negative offsets, and safe margins strictly smaller than half the printable width/height.
- `baseCostCents` must be a non-negative integer paired with a 3-letter ISO-4217 currency (`Money`).

## Clean Architecture & DDD Boundaries
- `src/domain/` is pure TypeScript — zero imports from Fastify, Drizzle, `pg`, `node:fs`, or Gelato/external DTOs.
- `src/infrastructure/adapters/gelato/` is the sole Anti-Corruption Layer translating raw Gelato catalog responses into internal domain inputs.
- Persistence owns PostgreSQL schema `catalog` exclusively (`pgSchema('catalog')`). No cross-schema SQL joins or foreign keys.
- API DTOs and request validators come strictly from `@cilqe/generated-types` (defined in `contracts/openapi/catalog-templates.yaml` and `contracts/jsonschema/domain-primitives.json`).

## Verification
- Pure domain tests: `pnpm --filter @cilqe/catalog-templates test`
- Architecture check: `pnpm arch:check`
