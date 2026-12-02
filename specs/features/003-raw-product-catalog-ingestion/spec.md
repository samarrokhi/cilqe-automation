# Feature Spec 003: Raw Product Catalog Ingestion (Grouped Product Families & On-Demand Pricing)

- **Status:** Approved
- **Owner:** Catalog / Platform
- **Affected Bounded Contexts:** `catalog-templates`, `workflows`, `dashboard`
- **Related ADRs:** [0004-raw-product-catalog-families](../../architecture/0004-raw-product-catalog-families.md), [0002-provider-agnostic-template-ingestion](../../architecture/0002-provider-agnostic-template-ingestion.md)
- **Auth Dependency:** [002-dashboard-auth](../002-dashboard-auth/spec.md) (`@cilqe/auth` JWT identity & RBAC)
- **Beads Epics:** `cilqe-53z` (003), `cilqe-avk` (003.1), `cilqe-5vv` (003.2), `cilqe-l03` (003.3), `cilqe-46t` (003.4), `cilqe-xja` (003.5) — all closed/verified

---

## 1. Problem & Goal

Operators need to discover, ingest, and review **raw physical POD products** from Gelato's Product Catalog API v3 (`product.gelatoapis.com/v3`) without first creating templates in the Gelato web UI. Because Gelato models each size × color × print combination as an individual `productUid` (over 189,000 activated SKUs / 218,000 total in `t-shirts` alone), raw products must be filterable prior to ingestion, grouped deterministically into **Product Families**, enriched with a representative base cost at ingest time, and support **on-demand full-variant price enrichment** before Stage 2 artwork attachment and Shopify publishing.

### Goal
1. Provide catalog discovery (`GET /v1/providers/{provider}/catalogs`, `GET /v1/providers/{provider}/catalogs/{catalogUid}`), family-level progressive search (`POST /v1/providers/{provider}/catalogs/{catalogUid}/search`), and cached card hydration (`POST /v1/providers/{provider}/catalogs/{catalogUid}/hydrate-families`) backed by `ProviderCatalogAdapter` (`GelatoCatalogAdapter` in `services/catalog-templates/src/infrastructure/adapters/gelato/`) and authenticated Next.js BFF caching (`apps/dashboard/src/lib/bff-catalog-cache.ts`).
2. Enable idempotent, Temporal-orchestrated raw product ingestion (`POST /v1/providers/{provider}/ingest-raw-products`) supporting both:
   - **`catalog_filter` mode:** fetch and ingest matching SKUs from a catalog search query (`limit` up to 100, `offset`, `attributeFilters`).
   - **`product_uids` mode:** fetch and ingest one or more explicit `productUid`s (e.g., `apparel_product_gca_t-shirt_..._stanley-stella_sttu200`).
3. Group ingested SKUs into provider-agnostic **`RawProductFamily`** aggregates keyed by `(provider, externalFamilyKey)` with nested **`RawProductVariant`** items, `colorHex` extraction, normalized `dimensions`, `weightGrams`, `isPrintable`/`isStockable`, and per-market `basePriceSummaries`.
4. Fetch a representative base manufacturing cost per family during ingestion (`fetchBasePrice: true` default) and support **on-demand variant price enrichment** (`POST /v1/raw-product-families/{id}/enrich-prices`) via `rawProductPriceEnrichmentWorkflow`.
5. Provide a dedicated list-first **Raw Products** browser (`/raw-products` with Supplier Catalog + Saved Products tabs, filtering, and pagination) and detail curation workspace (`/raw-products/[id]`) in `apps/dashboard`, while keeping **Templates** (`/templates`) dedicated to created/defined `BlankTemplate` records.

### Non-Goals
- Attaching artwork packages, generating mockups, or setting retail prices (Stage 2 enrichment spec).
- Reusable multi-blank Offer / Drop Kit presets (Stage 2 enrichment spec, consuming `SHORTLISTED` House Blanks with `isSelectedForOffers` variants).
- Creating products in Shopify or submitting orders to Gelato Orders API v4 (Stage 3 publishing spec).
- Replacing or removing existing `/v1/blank-templates*` endpoints or `/templates` UI.

---

## 2. Ubiquitous Language & Domain Rules

Terms follow [glossary.md](../../domain/glossary.md) and invariants in [invariants.md](../../domain/invariants.md).

- **`RawProductFamily`:** Provider-agnostic aggregate keyed by `(provider, externalFamilyKey)` representing a logical product line (e.g., *Stanley Stella STTU200 · Organic Unisex Crewneck T-Shirt*, with print placement surfaced cleanly via `printPlacementLabel`) grouping one or more `RawProductVariant` SKUs. Holds `catalogUid`, `name`, `category` (`BlankCategory`), `status` (`IMPORTED` | `SHORTLISTED` | `ARCHIVED`), `version`, canonical `contentHash`, `familyAttributes`, `variantAxes`, `basePriceSummaries[]`, `variants[]`, `lastSyncedAt`, `createdAt`, `updatedAt`.
- **`RawProductVariant`:** Concrete vendor SKU inside a family (`id`, `externalProductUid`, `status`: `ACTIVE` | `DEACTIVATED` | `DEPRECATED` | `DISCONTINUED`, `title`, `options`, `colorHex`, `weightGrams`, `dimensions[]`, `isPrintable`, `isStockable`, `supportedCountries[]`, `notSupportedCountries[]`, `isSelectedForOffers`, `prices: MarketPriceDto[]`).
- **House Blank & Variant Matrix Curation:** A `SHORTLISTED` `RawProductFamily` serves as a curated **House Blank**. Operators select or deselect individual SKUs in a Color × Size matrix (`isSelectedForOffers`, defaulting to `true` for `ACTIVE` variants on creation and preserved across re-ingestion unless `DISCONTINUED`) and check target-market availability against `supportedCountries` / `notSupportedCountries`.
- **`RawProductFamilyBasePriceSummary`:** Derived summary per `(country, currency)` computed from priced variants: `{ country, currency, minUnitCostCents, maxUnitCostCents, pricedVariantCount, totalVariantCount }`.
- **`RawProductIngestionRun`:** Tracked batch execution (`catalog_filter`, `product_uids`, or `enrich_prices`) persisted in `catalog.raw_product_ingestion_runs` with `UNIQUE (provider, idempotency_key)` and `request_hash` (`202` replay / `409` conflict).
- **Merge vs. Soft-Discontinue Semantics:**
  - `product_uids` ingestion merges/unions newly fetched variants into an existing matching family without marking previously ingested sibling variants `DISCONTINUED`.
  - `catalog_filter` ingestion updates matching variants and preserves existing multi-market `prices[]` on each variant.
- **No-Op Detection (`INV-CAT-01` / `INV-SAFE-02`):** Material changes compute a canonical SHA-256 `contentHash`; unchanged re-ingestion returns outcome `UNCHANGED` without bumping `version`.
- **RBAC (`INV-AUTH-01`):** `viewer`+ may browse catalogs, search, list/inspect families and runs; `operator`+ may ingest raw products, shortlist/update families, and trigger price enrichment; `admin` is required to set `status: 'ARCHIVED'`.

---

## 3. Contract & Schema Changes

- **JSON Schema (`contracts/jsonschema/domain-primitives.json`) + `scripts/codegen.mjs`:**
  - Add `RawProductFamilyStatus`, `RawProductVariantStatus`, `RawProductRunMode`, `ProviderCatalogSummaryDto`, `ProviderCatalogAttributeValueDto`, `ProviderCatalogAttributeDto`, `ProviderCatalogDetailDto`, `CatalogSearchRequest`, `CatalogSearchPreviewItemDto`, `CatalogColorOptionDto`, `CatalogFamilyBasePriceDto`, `CatalogSearchFamilyPreviewDto` (including `inferredCategory`, `brand`, `printPlacementLabel`, `fabricSummary`, `supplierUrl`, `previewImageUrl`, `isExactSummary`, `colorOptions`, `sizeOptions`, `basePrice`), `CatalogSearchResponseDto` (returning family-paginated `families[]`, `items[]`, `totalEstimated`, `totalFamilies`, `limit`, `offset`, `hasMore`, and `attributeHits`), `HydrateCatalogFamilyItemRequest`, `HydrateCatalogFamiliesRequest`, `HydratedCatalogFamilySummaryDto`, `HydrateCatalogFamiliesResponseDto`, `PaginatedRawProductFamiliesResponseDto` (`items`, `total`, `limit`, `offset`, `hasMore`), `RawProductDimensionDto`, `RawProductFamilyBasePriceSummaryDto`, `RawProductVariantDto` (with `isSelectedForOffers`), `RawProductVariantSelectionPatch`, `RawProductFamilyDto`, `IngestRawProductsRequest`, `UpdateRawProductFamilyRequest` (supporting `variantSelections[]`), `EnrichFamilyPricesRequest`, `RawProductIngestionItemResultDto`, `RawProductIngestionRunDto`.
  - Export AJV validators for `CatalogSearchRequest`, `HydrateCatalogFamiliesRequest`, `IngestRawProductsRequest`, `UpdateRawProductFamilyRequest`, `EnrichFamilyPricesRequest`, `RawProductFamilyDto`, `RawProductIngestionRunDto`.
- **OpenAPI (`contracts/openapi/catalog-templates.yaml` v0.3.4):**
  - `GET /v1/providers/{provider}/catalogs`
  - `GET /v1/providers/{provider}/catalogs/{catalogUid}`
  - `POST /v1/providers/{provider}/catalogs/{catalogUid}/search` (returns family-paginated `CatalogSearchResponseDto` with `totalFamilies`, `limit`, `offset`, `hasMore`)
  - `POST /v1/providers/{provider}/catalogs/{catalogUid}/hydrate-families` (accepts `HydrateCatalogFamiliesRequest`, returns `HydrateCatalogFamiliesResponseDto` with cached full variant counts, colors, sizes, fabric specs, and representative market base prices)
  - `POST /v1/providers/{provider}/ingest-raw-products`
  - `GET /v1/raw-product-runs/{runId}`
  - `GET /v1/raw-product-families` (supports `provider`, `catalogUid`, `status`, `search`, `limit`, `offset`; returns `PaginatedRawProductFamiliesResponseDto`)
  - `GET /v1/raw-product-families/{id}`
  - `PATCH /v1/raw-product-families/{id}`
  - `POST /v1/raw-product-families/{id}/enrich-prices`
- **AsyncAPI (`contracts/asyncapi/events.yaml`):**
  - `catalog.raw-product-family.ingested` (`RawProductFamilyIngested`)
  - `catalog.raw-product-prices.enriched` (`RawProductPricesEnriched`)
- **Temporal (`packages/temporal-contracts/src/index.ts`):**
  - Add `QUERIES.GET_RAW_PRODUCT_RUN_STATUS = 'getRawProductRunStatus'`.
  - Add `NormalizedRawProductFamily`, `NormalizedRawProductVariant`, `RawProductIngestionWorkflowInput`, `RawProductPriceEnrichmentWorkflowInput`, `RawProductIngestionStatus`, and `CatalogRawProductActivities`.
- **Database (`services/catalog-templates/drizzle/0001_raw_product_families.sql` & `0002_raw_product_variant_selection.sql`):**
  - `catalog.raw_product_families` (`UNIQUE (provider, external_family_key)`)
  - `catalog.raw_product_variants` (`FK -> raw_product_families.id ON DELETE CASCADE`, `UNIQUE (family_id, external_product_uid)`, including `is_selected_for_offers boolean DEFAULT true NOT NULL`)
  - `catalog.raw_product_ingestion_runs` (`UNIQUE (provider, idempotency_key)`)

---

## 4. Edge Cases, Failure Modes & Provider Safety

1. **Gelato v3 Live API Payload Quirks:**
   - `GET /v3/catalogs` wraps results in `{ data: [...], pagination: {...} }`.
   - `GET /v3/catalogs/{catalogUid}` returns `productAttributes[].values` as an array on most attributes, but as a JSON object map on `ProductModel` — `GelatoCatalogMapper` normalizes both shapes.
   - `dimensions` keys vary between `/v3/products/{uid}` (`"Color HEX Code"`, `"Primary fabric type"`) and `products:search` (`"Colorhexcodetmpnew"`, `"Primaryfabrictype"`) — normalize keys cleanly and prefer non-placeholder hex codes when extracting `colorHex`.
   - `POST /v3/catalogs/{catalogUid}/products:search` enforces a hard `limit <= 100` cap per request (returning HTTP `400` if exceeded), defaults `ProductStatus: ['activated']` when omitted, and returns flat sequential SKUs rather than grouped families — `GelatoCatalogAdapter` incrementally scans multi-batch waves into a cached `FamilyIndexState` so pagination advances strictly by deduplicated **Product Family**.
   - `hits.attributeHits.ProductStatus` includes `deprecated` and `deactivated` counts even when filtering `ProductStatus: ['activated']` — `computeFilteredTotalEstimated` sums only the requested status keys (e.g., `189,355` active T-shirt SKUs rather than `218,036`).
   - Gelato Catalog API v3 returns **no product photos** (`previewUrl` absent, `contentAreas: []`, `productTypeUid: null`), uses `"none"` sentinels on unbranded `ApparelManufacturer` / `ApparelManufacturerSKU`, uses hyphenated combo sizes (`s-m`, `l-xl`), and distinguishes drinkware types by `MugMaterial` (`ceramic-white`, `porcelain-white`, `metal-enamel-white`, `stainless-steel-white`).
   - Gelato's Cloudflare edge returns `403 Error 1010` (`browser_signature_banned`) to bare scripted User-Agents; all Gelato HTTP requests MUST include `User-Agent: cilqe-automation/0.1`.
2. **Best-Effort Price Fetching & Rate Limits:**
   - Individual SKU `404` or empty `/prices` responses must NOT abort the whole family/batch; record priced variants where available and let operators retry/enrich missing prices later.
   - HTTP `429`, `5xx`, and network errors throw retryable `ProviderAdapterError` (`retryable: true`) so Temporal retries with exponential backoff; enrichment chunks UIDs in batches of 15.
3. **3-Mode Provider Safety (`INV-SAFE-01`):**
   - **`mock` (default):** Uses sanitized Gelato v3 fixtures in `services/catalog-templates/fixtures/` with zero network calls.
   - **`sandbox` / `live`:** Requires `GELATO_API_KEY` (fails fast if missing). Supports `CATALOG_PROVIDER_MODE` override on `catalog-templates` / `catalog-templates-worker` while keeping `identity` JWT verification (`allowMockKey`) tied to global `PROVIDER_MODE`.

---

## 5. Acceptance Criteria (Given / When / Then)

- **AC-01 (Clean Architecture & Contract Sync):** `pnpm contracts:lint`, `pnpm contracts:check`, and `pnpm arch:check` pass with zero violations; `GelatoCatalogAdapter`/`GelatoCatalogMapper` remain isolated inside `infrastructure/adapters/gelato/`.
- **AC-02 (Catalog Discovery & Search Normalization):** Given `GET /v3/catalogs` and `GET /v3/catalogs/t-shirts` (including object-mapped `ProductModel.values`), `GelatoCatalogMapper` normalizes catalogs, attribute definitions, and `hits.attributeHits` into `ProviderCatalogSummaryDto`, `ProviderCatalogDetailDto`, and `CatalogSearchResponseDto`.
- **AC-03 (Deterministic Family Grouping):** Given multiple Stanley/Stella STTU200 SKUs differing only by `GarmentColor` and `GarmentSize`, `groupGelatoProductsIntoFamilies` groups them under a single `RawProductFamily` with `variantAxes: ['GarmentColor', 'GarmentSize']` and extracted `colorHex` swatches.
- **AC-04 (Explicit `productUid` Ingestion & Representative Base Price):** Given `POST /v1/providers/gelato/ingest-raw-products` with `mode: 'product_uids'`, `productUids: ['apparel_product_gca_t-shirt_..._stanley-stella_sttu200']`, `country: 'DE'`, `currency: 'EUR'`, `fetchBasePrice: true`, the workflow fetches the product, fetches 1 representative `/prices` call (`2494` cents), and persists the family with `basePriceSummaries` populated (`minUnitCostCents: 2494`, `pricedVariantCount: 1`).
- **AC-05 (Catalog Filter Ingestion & Variant Union):** Ingesting via `mode: 'catalog_filter'` groups matching products and fetches 1 base price per family; subsequent `product_uids` ingestion into the same family merges variants without discontinuing existing variants.
- **AC-06 (On-Demand Price Enrichment):** Given an ingested `RawProductFamily` with unpriced variants, `POST /v1/raw-product-families/{id}/enrich-prices` (`{ country: 'US', currency: 'USD' }`) enriches all active variants via `rawProductPriceEnrichmentWorkflow`, updates `basePriceSummaries` for `US/USD`, and preserves existing `DE/EUR` prices.
- **AC-07 (Idempotency & RBAC):** Replaying `Idempotency-Key` with identical payload returns `202` with the existing run; reusing with different payload returns `409`; `viewer` gets `403` on ingest/PATCH/enrich; only `admin` can set `ARCHIVED`.
- **AC-08 (Temporal Workflow Determinism & Offline Tests):** `rawProductIngestionWorkflow` and `rawProductPriceEnrichmentWorkflow` pass `bundleWorkflowCode` and `@temporalio/testing` unit tests.
- **AC-09 (Dashboard Raw Products Browser & Dedicated Templates Page):** `/raw-products` provides a list-first, filtered, and paginated **Supplier Catalog** browser plus a filtered/paginated **Saved Products** view with grouped family cards, color swatches, representative base prices, shortlisting, and drill-down into `/raw-products/[id]` for on-demand variant price enrichment; `/templates` remains dedicated to Blank Templates; Playwright E2E tests pass.
- **AC-10 (Monorepo Gate & Live Docker Smoke):** `pnpm verify` exits `0`, and rebuilt Docker Compose passes live smoke check against Gelato API v3 in `CATALOG_PROVIDER_MODE=sandbox`.
- **AC-11 (Family-First Live Search & Single-Family Selection):** Given `POST /v1/providers/gelato/catalogs/{catalogUid}/search`, the response includes family-paginated grouped `families[]` (`familyKey`, `familyTitle`, `inferredCategory`, `brand`, `printPlacementLabel`, `fabricSummary`, `supplierUrl`, `familyAttributes`, `variantCount`, `isExactSummary`, `colorOptions`, `sizeOptions`, `colorSwatches`, `sampleProductUids`, `basePrice`) plus `totalFamilies`, `limit`, `offset`, and `hasMore`. On `/raw-products`, operators browse live supplier families using POD sourcing presets, attribute filters, and pagination, and click **Select Product** on a family card to save that vetted product family for curation.
- **AC-12 (Variant Selection Matrix & Market Availability Warnings):** On `/raw-products/[id]`, operators can toggle individual variants (`isSelectedForOffers`) via a Color × Size matrix (or list), filter/deselect variants unavailable in a target country (`notSupportedCountries` / `supportedCountries` mismatch surfaced via an amber warning banner), and persist `variantSelections[]` via `PATCH /v1/raw-product-families/{id}` (returning `400` `VARIANT_NOT_FOUND` for unknown UIDs and preserving selections across re-ingestion).
- **AC-13 (List-First Filtered & Family-Paginated UX):** `/raw-products` MUST NOT render bulk ingestion forms (`Ingest Raw Products`, `Ingest by Product UIDs`, `Max SKUs to Ingest`, `Preview Matches`, or `Ingest Matching Products`). **Supplier Catalog** auto-loads deduplicated Product Families whenever catalog, preset, attribute filters, or page controls (`limit`/`offset`) change, paginating strictly by **Product Family** (`limit` default `12`, zero duplicate families across pages, accurate `hasMore` and exact `totalFamilies` once the upstream SKU stream is exhausted) and rendering `Previous` / `Next` controls. **Saved Products** queries `GET /v1/raw-product-families` with server-side filtering (`search`, `catalogUid`, `status`) and pagination (`limit=12`, `offset`, `total`, `hasMore`) and renders pagination controls (`Previous` / `Next`).
- **AC-14 (Accurate Hydrated Product Cards, Base Pricing & Category Visual Preview):** Product cards in `/raw-products` MUST NOT display misleading partial single-page variant counts (e.g., `1 variants` before selection vs full variants after), unfiltered inactive SKU counts in `totalEstimated`, external supplier links on mini cards, or raw `"none"` / print-code metadata; they hydrate exact total variant counts, full color palettes (interactive swatches), size ranges, fabric/GSM specs, and representative market base prices (`From €XX.XX`) via `POST /v1/providers/{provider}/catalogs/{catalogUid}/hydrate-families` (splitting mug families by `MugMaterial`), and render non-overlapping category-matched studio visuals (matching plurals like `mugs` -> `mug`, unknown -> generic blank box rather than a T-shirt).
- **AC-15 (Authenticated BFF & Adapter Catalog Caching):** Read-only supplier catalog browsing endpoints (`GET /api/catalog/providers/{provider}/catalogs`, `GET /api/catalog/providers/{provider}/catalogs/{catalogUid}`, `POST .../search`, and `POST .../hydrate-families`) MUST be cached with TTL and singleflight deduplication in the dashboard BFF (strictly after session authentication and Origin parity validation, returning `X-Cilqe-Bff-Cache: HIT|MISS|BYPASS`) as well as in `GelatoCatalogAdapter`, never caching mutations or non-200 responses.

---

## 6. Beads Decomposition Checklist

- [x] Epic `cilqe-53z` (Spec 003) created and linked to `specs/features/003-raw-product-catalog-ingestion/spec.md`
- [x] Contract, backend domain/persistence/ACL, HTTP/Temporal workflows, Dashboard `/raw-products`, and live Docker verification (`cilqe-53z` & `cilqe-avk` variant selection matrix & POD presets)
- [x] `cilqe-5vv` (Spec 003.2): List-first filtered & paginated `/raw-products` UX and `GET /v1/raw-product-families` pagination
- [x] `cilqe-l03` (Spec 003.3): Pragmatic POD product card redesign, `ProductFamilyVisual`, and `POST .../hydrate-families`
- [x] `cilqe-46t` (Spec 003.4): Authenticated BFF/adapter catalog caching, filtered SKU counts, `MugMaterial` grouping, and non-overlapping category visuals
- [x] `cilqe-xja` (Spec 003.5): Family-level progressive deduplicated pagination, combo size ordering, and mini-card cleanup (no external supplier links on mini cards)
