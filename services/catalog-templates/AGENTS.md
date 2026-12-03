# `catalog-templates` Service Rules

Stateless, TTL-cached Supplier Catalog bounded context for Step 1 of Pipeline A: live supplier catalog discovery, family-paginated product search, full family variant loading, and chunked per-SKU base pricing against Gelato Product Catalog API v3 (`product.gelatoapis.com/v3`).

Legacy `BlankTemplate` ingestion was retired by ADR 0006 / Spec 005.

## Clean Architecture & DDD Boundaries
- `src/domain/` is pure TypeScript — zero imports from Fastify, `node:fs`, or Gelato DTOs.
- `src/infrastructure/adapters/gelato/` is the sole Anti-Corruption Layer translating raw Gelato Product Catalog API v3 responses (`GelatoCatalogAdapter`, `GelatoCatalogMapper`).
- HTTP endpoints enforce `@cilqe/auth` JWT verification & RBAC (`viewer`+ browse/search/family-variants, `operator`+ live `/prices`) and validate payloads via `@cilqe/generated-types`.

## Verification
- Pure domain & service tests: `pnpm --filter @cilqe/catalog-templates test`
- Architecture check: `pnpm arch:check`
