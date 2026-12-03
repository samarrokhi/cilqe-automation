# Feature Spec 004: Live Product Detail, Chunked Variant Pricing & Merchandising Offers / Bundles

- **Status:** Implemented
- **Owner:** Merchandising / Catalog / Platform
- **Affected Bounded Contexts:** `catalog-templates`, `merchandising`, `workflows`, `dashboard`
- **Related ADRs:** [0005-live-product-offers-and-merchandising-context](../../architecture/0005-live-product-offers-and-merchandising-context.md), [0004-raw-product-catalog-families](../../architecture/0004-raw-product-catalog-families.md), [0002-provider-agnostic-template-ingestion](../../architecture/0002-provider-agnostic-template-ingestion.md)
- **Auth Dependency:** [002-dashboard-auth](../002-dashboard-auth/spec.md) (`@cilqe/auth` JWT identity & RBAC)
- **Beads Epic:** `cilqe-fjt` (`cilqe-fjt.1` – `cilqe-fjt.5`)

---

## 1. Problem & Goal

Previously, clicking **Select Product** on `/raw-products` persisted an entire `RawProductFamily` (often 70–200 SKUs) into `catalog.raw_product_families` via Temporal before the operator could even inspect its full Color × Size matrix, fulfillment availability, or per-variant base prices. That caused database pollution from browse-and-abandon exploration, locked each family to a single global `isSelectedForOffers` boolean, and triggered unnecessary per-SKU Gelato `/prices` API calls across unwanted colors and sizes.

### Goal
1. Make `/raw-products` a purely live, read-only supplier catalog browser: clicking a product card (**Inspect & Configure**) navigates directly to a bookmarkable, non-persisted detail page (`/raw-products/[provider]/[catalogUid]/[familyKey]?country=DE&currency=EUR`) with zero DB writes on browse or inspect.
2. Add live supplier family variant retrieval (`POST /v1/providers/{provider}/catalogs/{catalogUid}/family-variants`) that paginates past Gelato's 100-SKU `products:search` cap to load all active variants for a product family, plus synchronous chunked variant pricing (`POST /v1/providers/{provider}/prices`, max 15 `productUids` per call, bounded concurrency + TTL cache).
3. On the live detail page, place the target market (`country`, `currency`) above the Color × Size matrix, **auto-select all variants available in the chosen country** on initial load (with clickable row/column headers, `Core S–XL`, `Select All Available`, and `Clear All` helpers), load prices in client-side chunks of 15 with live progress, and require prices for all selected variants before committing.
4. Scaffold a dedicated **`services/merchandising`** microservice (Clean Architecture, Drizzle `merchandising` Postgres schema, port `3003`) owning **`ProductOffer`** (single-product snapshot) and **`ProductBundle`** (multi-item market-locked bundle supporting multiple items from the same family) with lightweight management UI in a dedicated top-nav **Offers & Bundles** workspace (`/offers` and `/bundles`).
5. Cleanly remove `raw_product_families`, `raw_product_variants`, and `raw_product_ingestion_runs` DB tables, HTTP endpoints, use cases, and raw-product Temporal workflows (`rawProductIngestionWorkflow`, `rawProductPriceEnrichmentWorkflow`), while keeping `BlankTemplate` (`/templates`) and live supplier catalog discovery intact.

### Explicit Non-Goals
- Setting retail prices, calculating gross margins, or configuring bundle discount rules (`INV-MERCH-02` enforcement remains Stage 2).
- Attaching `ArtworkPackage` assets, rendering product mockups, or publishing offers/bundles to Shopify or Gelato Orders API v4 (Stage 2 & Stage 3 specs).
- Persisting `RawProductFamily` or "Saved Blanks / Favorites" tables in Postgres.
- Replacing or modifying `/v1/blank-templates*` or the `/templates` UI.

---

## 2. Ubiquitous Language & Domain Rules

Terms follow [glossary.md](../../domain/glossary.md) and invariants in [invariants.md](../../domain/invariants.md).

- **`CatalogFamilyDetail` / `CatalogVariantDetail` / `CatalogVariantPriceQuote`:** Ephemeral, read-only live supply DTOs returned by `services/catalog-templates` without DB persistence.
- **`ProductOffer`:** Aggregate in `services/merchandising` capturing `id`, `title`, `provider`, `catalogUid`, `externalFamilyKey`, `country`, `currency`, `familyName`, `brand`, `printPlacementLabel`, `fabricSummary`, `familyAttributes`, `variantAxes`, `variants: OfferVariantSnapshot[]`, `createdBy`, `createdAt`, and `updatedAt`.
- **`ProductBundle`:** Aggregate in `services/merchandising` capturing `id`, `title`, locked market (`country`, `currency`), ordered `items: ProductBundleItem[]`, `createdBy`, `createdAt`, and `updatedAt`.
- **`ProductBundleItem`:** Entity inside `ProductBundle` with `id`, `bundleId`, `position`, `label` (optional custom label defaulting to family name, e.g., *"His Tee — Dark Colors"*), `quantity` (integer `>= 1`), `provider`, `catalogUid`, `externalFamilyKey`, `familyName`, `brand`, `printPlacementLabel`, `fabricSummary`, `familyAttributes`, `variantAxes`, `variants: OfferVariantSnapshot[]`, `createdAt`, and `updatedAt`.
- **`OfferVariantSnapshot`:** Value object inside `ProductOffer` or `ProductBundleItem` capturing `externalProductUid`, `title`, `options`, `colorHex`, `weightGrams`, `dimensions`, `supportedCountries`, `notSupportedCountries`, `unitCostCents` (non-negative integer), `currency`, and `priceFetchedAt`.

### Domain Invariants
1. **Non-Empty Variant Snapshot:** Every `ProductOffer` and every `ProductBundleItem` MUST contain **at least 1** `OfferVariantSnapshot`. Attempting to create an offer/item with 0 variants or removing the last remaining variant MUST fail with `400` (`LAST_VARIANT_REQUIRED`).
2. **Locked Market & Currency Consistency:**
   - Every `OfferVariantSnapshot` inside a `ProductOffer` or `ProductBundleItem` MUST have `unitCostCents >= 0` and `currency` matching the parent Offer or Bundle's `currency`.
   - Adding an item to an existing `ProductBundle` MUST match the bundle's `(country, currency)` (mismatches fail with `400` `MARKET_MISMATCH`).
3. **Multiple Items per Family in a Bundle:** A `ProductBundle` MAY contain multiple distinct `ProductBundleItem` records referencing the same `(provider, catalogUid, externalFamilyKey)` (each item gets its own UUID `itemId`, `label`, `quantity`, and `variants[]`).
4. **Empty Draft Bundle Handling:** A `ProductBundle` MAY be created empty (e.g., via `+ Create New Bundle` before or during item addition) or have all items removed via `DELETE /v1/bundles/{id}/items/{itemId}` (an empty bundle remains editable/deletable).
5. **Commit Price Precondition:** Saving a `ProductOffer` or adding a `ProductBundleItem` requires loaded base costs for every selected variant. If any selected variant lacks a cached quote for the active `(country, currency)`, the UI automatically runs chunked price loading for missing selected UIDs prior to submitting.
6. **RBAC (`INV-AUTH-01`):**
   - `viewer`+ may browse `/raw-products`, inspect live product detail (`family-variants`), and read saved Offers and Bundles.
   - `operator`+ is required to trigger live per-SKU price lookups (`POST /v1/providers/{provider}/prices`), refresh prices, and create/update/delete `ProductOffer` and `ProductBundle` records.

---

## 3. Contract & Schema Changes

- **JSON Schema (`contracts/jsonschema/domain-primitives.json`) + `scripts/codegen.mjs`:**
  - **Add live supply DTOs & validators:** `CatalogVariantDetailDto`, `CatalogFamilyVariantsRequest`, `CatalogFamilyVariantsResponseDto`, `CatalogVariantPriceQuoteDto`, `CatalogVariantPricesRequest` (`productUids` array `minItems: 1`, `maxItems: 15`, `country`, `currency`), `CatalogVariantPricesResponseDto` (`quotes`, `missingProductUids`, `country`, `currency`).
  - **Add merchandising DTOs & validators:** `OfferVariantSnapshotDto`, `ProductOfferDto`, `CreateProductOfferRequest`, `UpdateProductOfferRequest`, `RefreshOfferPricesRequest`, `PaginatedProductOffersResponseDto`, `ProductBundleItemDto`, `ProductBundleDto`, `CreateProductBundleRequest`, `UpdateProductBundleRequest`, `AddBundleItemRequest`, `UpdateBundleItemRequest`, `RefreshBundlePricesRequest`, `PaginatedProductBundlesResponseDto`.
  - **Remove legacy raw-product persistence DTOs/validators:** `RawProductFamilyStatus`, `RawProductVariantStatus`, `RawProductRunMode`, `RawProductDimensionDto`, `RawProductFamilyBasePriceSummaryDto`, `RawProductVariantDto`, `RawProductVariantSelectionPatch`, `RawProductFamilyDto`, `PaginatedRawProductFamiliesResponseDto`, `IngestRawProductsRequest`, `UpdateRawProductFamilyRequest`, `EnrichFamilyPricesRequest`, `RawProductIngestionItemResultDto`, `RawProductIngestionRunDto`.
- **OpenAPI (`contracts/openapi/catalog-templates.yaml` v0.4.0):**
  - **Add:** `POST /v1/providers/{provider}/catalogs/{catalogUid}/family-variants` (`viewer`+) and `POST /v1/providers/{provider}/prices` (`operator`+, max 15 `productUids`).
  - **Remove:** `POST /v1/providers/{provider}/ingest-raw-products`, `GET /v1/raw-product-runs/{runId}`, `GET /v1/raw-product-families`, `GET /v1/raw-product-families/{id}`, `PATCH /v1/raw-product-families/{id}`, `POST /v1/raw-product-families/{id}/enrich-prices`.
  - **Keep:** `/health`, `/v1/providers/{provider}/ingest-templates`, `/v1/ingestion-runs/{runId}`, `/v1/blank-templates*`, `GET /v1/providers/{provider}/catalogs*`, `POST .../search`, `POST .../hydrate-families`.
- **OpenAPI (`contracts/openapi/merchandising.yaml` v0.1.0):**
  - `GET /health`
  - `GET /v1/offers` (paginated `limit`, `offset`, `search`, `country`, `currency`) & `POST /v1/offers`
  - `GET /v1/offers/{id}`, `PATCH /v1/offers/{id}` (rename `title`, replace/remove `variantUids` while keeping `>= 1`), `DELETE /v1/offers/{id}`
  - `POST /v1/offers/{id}/refresh-prices` (accepts `{ country, currency, quotes: CatalogVariantPriceQuoteDto[] }`)
  - `GET /v1/bundles` (paginated `limit`, `offset`, `search`, `country`, `currency`) & `POST /v1/bundles`
  - `GET /v1/bundles/{id}`, `PATCH /v1/bundles/{id}` (rename `title`), `DELETE /v1/bundles/{id}`
  - `POST /v1/bundles/{id}/items`, `PATCH /v1/bundles/{id}/items/{itemId}` (update `label`, `quantity`, or prune variants while keeping `>= 1`), `DELETE /v1/bundles/{id}/items/{itemId}`
  - `POST /v1/bundles/{id}/refresh-prices` (accepts `{ country, currency, quotes: CatalogVariantPriceQuoteDto[] }`)
- **AsyncAPI (`contracts/asyncapi/events.yaml`):**
  - Remove `catalog.raw-product-family.ingested` and `catalog.raw-product-prices.enriched`.
- **Temporal (`packages/temporal-contracts/src/index.ts` & `services/workflows/`):**
  - Remove `QUERIES.GET_RAW_PRODUCT_RUN_STATUS`, `NormalizedRawProductFamily`, `NormalizedRawProductVariant`, `RawProductIngestionWorkflowInput`, `RawProductPriceEnrichmentWorkflowInput`, `RawProductIngestionStatus`, `CatalogRawProductActivities`, `rawProductIngestionWorkflow`, and `rawProductPriceEnrichmentWorkflow`.
- **Database Schema & Migrations:**
  - `services/catalog-templates/drizzle/`: add migration dropping `catalog.raw_product_variants`, `catalog.raw_product_families`, and `catalog.raw_product_ingestion_runs`.
  - `services/merchandising/drizzle/0000_merchandising_offers_bundles.sql`: create `merchandising.product_offers`, `merchandising.product_bundles`, and `merchandising.product_bundle_items` (with `ON DELETE CASCADE` from `product_bundle_items.bundle_id` to `product_bundles.id`).
- **Infrastructure (`infra/docker-compose.yml`):**
  - Add `merchandising` service (`PORT: 3003`, `${MERCHANDISING_PORT:-3103}:3003`, `PROVIDER_MODE`, `DATABASE_URL`) depending on healthy `postgres`, and add `MERCHANDISING_SERVICE_URL: http://merchandising:3003` + `depends_on: merchandising` to `dashboard`.

---

## 4. Edge Cases, Failure Modes & Provider Safety

1. **Gelato 100-SKU Pagination on Live Family Detail:**
   - Gelato `POST /v3/catalogs/{catalogUid}/products:search` caps each request at `100` SKUs, whereas popular garment families contain 150–250 active SKUs. `POST /v1/providers/{provider}/catalogs/{catalogUid}/family-variants` MUST loop through sequential/batched offsets filtering by `familyAttributes` + `ProductStatus: ['activated']` until all active SKUs belonging to `externalFamilyKey` are collected (guarding with a safe upper loop cap, e.g., 1,000 SKUs), caching the assembled `CatalogFamilyDetail` in both `GelatoCatalogAdapter` (15m TTL) and the Next.js BFF read cache (10m TTL, `X-Cilqe-Bff-Cache`).
2. **Chunked Live Pricing, Cancellation & Partial Quotes:**
   - Client chunks selected UIDs into batches of at most `15` UIDs per `POST /api/catalog/providers/{provider}/prices` call and updates progress (`Loaded X/Y prices...`).
   - Backend enforces bounded concurrency (`4` concurrent Gelato `/prices` calls) and caches each `(productUid, country, currency)` quote for `15` minutes.
   - Individual SKU `404` or empty supplier price responses return the SKU inside `missingProductUids[]` without failing the whole chunk; the UI clearly flags unpriced selected cells and blocks commit if any selected variant remains unpriced.
   - Switching `country` or `currency` on the detail page aborts in-flight price chunk requests via `AbortController`, preserves previously fetched market quotes in a market-keyed client map, and immediately recalculates country availability.
   - HTTP `429` / `5xx` from Gelato propagates a retryable upstream error (`503` / `429` with clear retry toast) without mutating any state.
3. **Ephemeral Detail State Resilience:**
   - Selected variant UIDs and fetched price quotes on `/raw-products/[provider]/[catalogUid]/[familyKey]` are persisted in `sessionStorage` keyed by `(provider, catalogUid, familyKey, country, currency)` so accidental page reloads preserve curation work without touching Postgres.
4. **3-Mode Provider Safety (`INV-SAFE-01`) & Cloudflare Guard:**
   - `mock` mode (default) uses sanitized Gelato fixtures in `services/catalog-templates/fixtures/` with zero outbound network calls.
   - `sandbox` / `live` requires `GELATO_API_KEY` and sends `User-Agent: cilqe-automation/0.1`.
   - `services/merchandising` contains zero external provider SDKs and obeys `INV-AUTH-01` via `@cilqe/auth`.
5. **Bundle Market Mismatch & Last-Variant Protection:**
   - Attempting to add an item with `(country, currency)` differing from the target `ProductBundle` returns `400 MARKET_MISMATCH` (and the `Add to Bundle` popover pre-filters existing bundles to matching `(country, currency)`).
   - Attempting to save an Offer/Bundle Item with 0 variants or delete the last variant of a saved Offer/Item returns `400 LAST_VARIANT_REQUIRED`.
   - Cost displays explicitly read **`Base unit cost (excl. shipping)`** so operators are aware shipping is excluded until Stage 2.

---

## 5. Acceptance Criteria (Given / When / Then)

- **AC-01 (Contract Sync & Architecture Fitness):** `pnpm contracts:lint`, `pnpm contracts:check`, and `pnpm arch:check` pass with zero violations; `services/merchandising` follows Clean Architecture and has zero imports from `services/catalog-templates` or external supplier SDKs.
- **AC-02 (Live Full-Family Variants > 100 SKUs):** Given a supplier family with `> 100` active SKUs (e.g., `120+` mock/sandbox SKUs), calling `POST /v1/providers/{provider}/catalogs/{catalogUid}/family-variants` paginates all matching SKUs and returns the complete `CatalogVariantDetail[]` list without DB persistence.
- **AC-03 (Synchronous Chunked Cached Pricing):** Given `operator`+ calls `POST /v1/providers/{provider}/prices` with `1..15` `productUids`, `country`, and `currency`, the endpoint resolves prices with bounded concurrency, caches hits for TTL, returns `quotes[]` + `missingProductUids[]`, and rejects `> 15` UIDs with `400`.
- **AC-04 (Clean Removal of Legacy Raw Persistence):** `raw_product_families`, `raw_product_variants`, `raw_product_ingestion_runs` tables/endpoints/use-cases and `rawProductIngestionWorkflow` / `rawProductPriceEnrichmentWorkflow` are cleanly removed; `/templates` (`/v1/blank-templates*`) continues passing all tests.
- **AC-05 (Merchandising Service CRUD & Postgres Isolation):** `services/merchandising` passes unit, HTTP, and Postgres integration tests in `merchandising.*` tables for creating, listing, renaming, variant-pruning (blocking last-variant deletion with `400`), refreshing prices, and deleting `ProductOffer` and `ProductBundle` records (including multiple items from the same family inside one bundle and `400 MARKET_MISMATCH` enforcement).
- **AC-06 (Live-Only Raw Products Grid):** `/raw-products` renders only the live **Supplier Catalog** grid (no `Saved Products` tab) and each card navigates to `/raw-products/[provider]/[catalogUid]/[familyKey]?country=...&currency=...` on click (**Inspect & Configure**).
- **AC-07 (Detail Page Auto-Selection & Matrix Helpers):** Opening the live product detail page renders studio preview + specs, sets target market (`country`, `currency`) above the Color × Size matrix, auto-selects all variants available in that country, supports clickable row/column headers (`Core S–XL`, `Select All Available`, `Clear All`), and flags unavailable variants cleanly.
- **AC-08 (Chunked Price Progress & Commit Guardrail):** Clicking **Load Prices** fetches prices for selected (or newly selected unpriced) variants in chunks of 15 showing live progress (`Loaded X/Y prices...`), displays base unit cost (excl. shipping) inline per matrix cell, and auto-loads or requires prices for all selected variants before saving an Offer or adding to a Bundle.
- **AC-09 (Save Single Offer & Add to Bundle Popover):** Clicking **Save as Single Product Offer** persists a `ProductOffer` snapshot in `services/merchandising` and offers a link to `/offers`; clicking **Add to Bundle** opens an inline popover listing existing bundles matching `(country, currency)` plus **+ Create New Bundle** (with item label and quantity), saves the `ProductBundleItem`, and shows a non-blocking toast with **Continue Browsing** / **Open Bundle**.
- **AC-10 (Dedicated Offers & Bundles Workspace + Price Refresh):** Top navigation includes **Offers & Bundles** (`/offers` / `/bundles`) where operators can list, inspect, rename Offers/Bundles/item labels, change item quantities, remove bundle items or individual variants, trigger **Refresh Prices** (BFF fetches live quotes from `catalog-templates` and persists refreshed costs in `merchandising`), delete Offers/Bundles, and jump back to the live detail page to configure another variant set.
- **AC-11 (RBAC Enforcement):** `viewer` can browse `/raw-products`, inspect live detail (`family-variants`), and view `/offers` & `/bundles`, while `POST /v1/providers/{provider}/prices` and all Offer/Bundle mutations return `403` for `viewer` and succeed for `operator`+.
- **AC-12 (Full Verification Gate & Docker Live Smoke):** `pnpm verify` exits `0`, Playwright E2E tests cover the full live detail → chunked pricing → Offer/Bundle → refresh/edit/delete flow, and Docker Compose builds cleanly with `merchandising` healthy on port `3003` (`3103`).

---

## 6. Beads Decomposition Checklist

- [x] Spec approved and linked to Beads Epic (`cilqe-fjt`)
- [x] Contract bead (`004-B1`): Contracts v0.4.0 (`catalog-templates`, `merchandising`, `domain-primitives`, `codegen`, legacy raw-product removal) — `cilqe-fjt.1`
- [x] Supply bead (`004-B2`, blocked by `cilqe-fjt.1`): Live family variants + chunked cached pricing in `catalog-templates` & clean removal of `raw_product_families` / raw Temporal workflows — `cilqe-fjt.2`
- [x] Merchandising bead (`004-B3`, blocked by `cilqe-fjt.1`): Scaffold `services/merchandising` (Clean Architecture, Drizzle `merchandising` schema, Offers & Bundles CRUD + price refresh, Docker & Postgres tests) — `cilqe-fjt.3`
- [x] Dashboard bead (`004-B4`, blocked by `cilqe-fjt.2`, `cilqe-fjt.3`): Live product detail page, chunked price loader, Add-to-Bundle popover, Offers & Bundles management UI + Playwright E2E — `cilqe-fjt.4`
- [x] QA verification bead (`004-B5`, blocked by `cilqe-fjt.4`): Full `pnpm verify`, Docker Compose rebuild with `merchandising`, and live Gelato + Offers/Bundles smoke check — `cilqe-fjt.5`
