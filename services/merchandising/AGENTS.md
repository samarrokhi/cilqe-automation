# `merchandising` Service Rules

Bounded context for curated merchandising offerings (`ProductOffer`, `ProductBundle`, `ProductBundleItem`, and self-contained `OfferVariantSnapshot` value objects).

## Domain Invariants
- **Non-Empty Variant Snapshot (`LAST_VARIANT_REQUIRED`):** Every `ProductOffer` and every `ProductBundleItem` MUST hold at least one `OfferVariantSnapshot`; pruning the last remaining variant is rejected with `400`.
- **Locked Market & Currency (`MARKET_MISMATCH`):** All variant snapshots on an Offer or Bundle must share the parent's `(country, currency)`, and items added to an existing `ProductBundle` must match the bundle's `(country, currency)`.
- **Multiple Items per Family:** A `ProductBundle` may contain multiple `ProductBundleItem` rows referencing the same supplier product family with distinct `id`, `label`, `quantity`, and curated variant subsets.

## Clean Architecture & DDD Boundaries
- `src/domain/` is pure TypeScript — zero imports from Fastify, Drizzle, `pg`, or external supplier SDKs.
- Zero cross-service imports (`services/catalog-templates`) and zero supplier API clients. Live price refreshes are fetched by the Dashboard BFF from `catalog-templates` and submitted as `CatalogVariantPriceQuoteDto[]` payloads.
- Persistence owns PostgreSQL schema `merchandising` exclusively (`pgSchema('merchandising')`).
- HTTP endpoints enforce `@cilqe/auth` JWT verification & RBAC (`viewer`+ read, `operator`+ mutate) and validate payloads via `@cilqe/generated-types`.

## Verification
- Unit & HTTP tests: `pnpm --filter @cilqe/merchandising test`
- Architecture check: `pnpm arch:check`
