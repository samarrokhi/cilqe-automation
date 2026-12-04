# ADR 0005: Live Product Detail, Chunked Variant Pricing & Merchandising Bounded Context

- **Status:** Accepted
- **Date:** 2026-12-03
- **Related Spec:** [004-live-product-offers-and-bundles](../features/004-live-product-offers-and-bundles/spec.md)
- **Amends / Supersedes in part:** [ADR 0004: Raw Product Catalog Ingestion, Grouped Product Families & On-Demand Pricing](./0004-raw-product-catalog-families.md)
- **Extended by:** [ADR 0006: Template-Less Creative Studio, Hybrid Mockup Generation & Retail Pricing Guardrails](./0006-template-less-creative-studio-and-retail-pricing.md)

## Context

[ADR 0004](./0004-raw-product-catalog-families.md) introduced a 3-tier curation funnel where clicking **Select Product** on `/raw-products` ingested an entire `RawProductFamily` into `catalog.raw_product_families` / `catalog.raw_product_variants` via Temporal (`rawProductIngestionWorkflow`), followed by a separate detail page (`/raw-products/[id]`) that persisted a single global `isSelectedForOffers` boolean per SKU and triggered Temporal `rawProductPriceEnrichmentWorkflow` across all active variants.

Operational review of that workflow revealed four structural friction points:
1. **Browse-and-Abandon Database Pollution:** Operators had to persist a full product family (often 70–200 SKUs) to Postgres just to inspect its full Color × Size matrix, weights, dimensions, and market availability.
2. **Global Variant Lock Across Offers:** Storing a single `isSelectedForOffers` flag on `RawProductFamily` prevented curating distinct variant subsets of the same blank for different offerings (e.g., dark tees vs. light tees in a multi-item bundle, or pastel colors for a single offer).
3. **Unnecessary Gelato `/prices` API Churn:** Because Gelato v3 requires one `/v3/products/{productUid}/prices` request per SKU, enriching an entire 180-variant family wasted quota and forced Temporal polling even when an operator only wanted 8–12 variants (e.g., Black/White × S–XL).
4. **Blurred Bounded Contexts:** Merchandising constructs (curated single-product offers and multi-item bundles) belong in the `merchandising` bounded context (`merchandising` Postgres schema, already provisioned in `infra/postgres/init-schemas.sql`) rather than inside `services/catalog-templates` (`catalog` schema).

## Decision

1. **Ephemeral Live Supplier Catalog & Bookmarkable Detail Route:**
   - `/raw-products` becomes a purely live, read-only supplier catalog browser (no `Saved Products` tab, no ingestion writes on browse or inspect).
   - Clicking **Inspect & Configure** on a family card navigates to `/raw-products/[provider]/[catalogUid]/[familyKey]?country={country}&currency={currency}`.
   - `services/catalog-templates` exposes `POST /v1/providers/{provider}/catalogs/{catalogUid}/family-variants`, which paginates past Gelato's 100-SKU `products:search` cap to return the complete `CatalogFamilyDetail` (`CatalogVariantDetail[]`, family metadata, studio preview info) backed by server-side and BFF TTL caches with zero database persistence.

2. **Direct Synchronous Chunked Variant Pricing (`POST /v1/providers/{provider}/prices`):**
   - Replace Temporal `rawProductPriceEnrichmentWorkflow` with a synchronous read-only pricing endpoint accepting `{ productUids (1..15), country, currency }`.
   - `GelatoCatalogAdapter` resolves prices with bounded concurrency (`4` workers) and a 15-minute server-side TTL cache per `(productUid, country, currency)`.
   - The Dashboard client chunks selected variant UIDs in batches of 15 with live progress (`Loaded 15/36 prices...`) and an `AbortController` on target-market switches, keeping `viewer` read-only and restricting live price fetches and Offer/Bundle commits to `operator`+.

3. **New `services/merchandising` Bounded Context (`merchandising` Schema):**
   - Scaffold `services/merchandising` using the standard 4-layer Clean Architecture layout (`domain` / `application` / `infrastructure` / `interfaces`), Fastify + `@cilqe/auth` JWT/RBAC (`INV-AUTH-01`), Drizzle ORM targeting the isolated `merchandising` Postgres schema (`infra/postgres/init-schemas.sql`), and Docker port `3003` (`${MERCHANDISING_PORT:-3103}`).
   - `services/merchandising` owns two aggregates:
     - **`ProductOffer`:** Single-product merchandising snapshot (`title`, `provider`, `catalogUid`, `externalFamilyKey`, locked `(country, currency)`, family metadata snapshot, and 1+ selected `OfferVariantSnapshot` records with loaded `unitCostCents`).
     - **`ProductBundle`:** Multi-item merchandising snapshot (`title`, locked `(country, currency)`, ordered `ProductBundleItem[]`). Each item carries its own `id`, optional `label`, `quantity >= 1`, family metadata snapshot, and 1+ `OfferVariantSnapshot` records. The same supplier product family MAY appear multiple times in a bundle as separate items.
   - Commit operations require all selected variants to carry loaded base costs for the target `(country, currency)` (auto-loading any unpriced selected variants before committing if needed).

4. **BFF-Orchestrated Live Price Refresh (Strict Service Decoupling):**
   - `services/merchandising` MUST remain 100% decoupled from supplier adapters (`@shopify/*`, Gelato, or `services/catalog-templates`).
   - When an operator clicks **Refresh Prices** on a saved `ProductOffer` or `ProductBundle`, the Next.js Dashboard BFF fetches fresh quotes from `services/catalog-templates` (`POST /v1/providers/{provider}/prices`, chunked in batches of 15) and submits the updated variant prices to `services/merchandising` (`POST /v1/offers/{id}/refresh-prices` or `POST /v1/bundles/{id}/refresh-prices`).

5. **Clean Removal of `RawProductFamily` Persistence & Raw Temporal Workflows:**
   - Remove `raw_product_families`, `raw_product_variants`, and `raw_product_ingestion_runs` tables (via Drizzle migration), endpoints, domain entities, use cases, and `rawProductIngestionWorkflow` / `rawProductPriceEnrichmentWorkflow` from `services/catalog-templates`, `services/workflows`, `contracts/`, and `packages/temporal-contracts`.
   - Retain `BlankTemplate` (`/v1/blank-templates*`, `/templates`) and live supplier catalog browsing (`catalogs`, `search`, `hydrate-families`, `family-variants`, `prices`) inside `services/catalog-templates`. *(Historical note: `BlankTemplate`, `/v1/blank-templates*`, and `/templates` were subsequently retired in Stage 2 by [ADR 0006](./0006-template-less-creative-studio-and-retail-pricing.md).)*

## Alternatives Considered

- **Keep `RawProductFamily` as a hidden backing table:** Rejected because storing full 100–200 SKU families per browse still pollutes Postgres and splits source-of-truth state between `catalog` and `merchandising`. Self-contained `OfferVariantSnapshot`s keep `merchandising` autonomous.
- **Place Offers & Bundles inside `services/catalog-templates`:** Rejected because `catalog-templates` represents supply/blank discovery (`catalog` schema) whereas Offers & Bundles belong to merchandising (`merchandising` schema) and will grow in Stage 2 (retail pricing, margins, artwork links, bundle promotions).
- **Keep Temporal workflows for per-SKU price lookups:** Rejected because 15-SKU chunked synchronous calls with TTL caching complete in ~1–2 seconds with clear incremental UI progress and zero Temporal task-queue overhead.

## Consequences & Guardrails

- `.dependency-cruiser.cjs` (`domain-no-outer-layers`, `domain-no-io-or-frameworks`, `application-no-infra-or-interfaces`, `no-cross-service-imports`, `dashboard-no-service-imports`, `acl-isolation`) applies identically to `services/merchandising` and `services/catalog-templates`.
- `services/merchandising` has zero third-party supplier SDK imports and zero cross-schema database foreign keys or joins (`infra/postgres/init-schemas.sql`).
- All Gelato HTTP reads inside `GelatoCatalogAdapter` continue sending `User-Agent: cilqe-automation/0.1` and obeying `CATALOG_PROVIDER_MODE` / `PROVIDER_MODE` (`INV-SAFE-01`).
- Unsaved variant curation and fetched market prices on the ephemeral detail page are buffered in `sessionStorage` + server TTL caches so accidental browser refreshes do not lose operator work.
