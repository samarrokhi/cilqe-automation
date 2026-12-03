# ADR 0004: Raw Product Catalog Ingestion, Grouped Product Families & On-Demand Pricing

- **Status:** Partially superseded by [ADR 0005](./0005-live-product-offers-and-merchandising-context.md) (live catalog discovery, grouping, pagination & caching retained; `RawProductFamily` DB persistence & raw Temporal workflows replaced)
- **Date:** 2026-12-02
- **Related Spec:** [003-raw-product-catalog-ingestion](../features/003-raw-product-catalog-ingestion/spec.md)
- **Amends:** [ADR 0002: Provider-Agnostic Template Ingestion & Hybrid Gelato Flow](./0002-provider-agnostic-template-ingestion.md)
- **Amended By:** [ADR 0005: Live Product Detail, Chunked Variant Pricing & Merchandising Bounded Context](./0005-live-product-offers-and-merchandising-context.md)

## Context

[ADR 0002](./0002-provider-agnostic-template-ingestion.md) modeled supply ingestion around pre-created Gelato Ecommerce Templates (`GET https://ecommerce.gelatoapis.com/v1/templates/{templateId}`). In practice, operators want to browse and ingest **raw catalog products** directly from Gelato's Product API v3 (`product.gelatoapis.com/v3`) *before* creating any storefront templates, group individual raw SKUs into coherent product families, inspect base manufacturing costs, shortlist candidate products, and later enrich chosen items with artwork and retail pricing for Shopify publishing.

Live inspection of Gelato's Product API v3 revealed several architectural constraints:
1. **Catalog Scale & Granularity:** Each `productUid` is a single concrete SKU variant (e.g., `apparel_product_gca_t-shirt_gsc_longsleeve-crew_gcu_unisex_gqa_organic_gsi_xxs_gco_black_gpr_4-0_stanley-stella_sttu200` is strictly `XXS / Black`). The `t-shirts` catalog alone contains over 218,000 SKUs across 11 brands, 298 colors, and 9 sizes.
2. **No Print Areas or Preview Photos on Raw v3 Products:** `GET /v3/products/{productUid}` returns `attributes`, `weight`, `dimensions`, and `supportedCountries` / `notSupportedCountries`, with `contentAreas: []` and no `previewUrl`.
3. **Per-SKU Pricing Endpoint:** Pricing lives at `GET /v3/products/{productUid}/prices?country={country}&currency={currency}` (one call per `productUid`). Eagerly fetching prices for hundreds of variants during bulk catalog ingestion risks rate limiting (`429`) and unnecessary API churn.
4. **Downstream Shopify + Gelato Fulfillment:** Gelato's `POST /v1/stores/{storeId}/products:create-from-template` requires a pre-existing Gelato Template ID and cannot take a raw `productUid` directly.

## Decision

1. **Coexistence of Raw Product Families and Dedicated Templates:**
   - Add a `RawProductFamily` aggregate and `ProviderCatalogAdapter` port inside `services/catalog-templates`, coexisting alongside `BlankTemplate`.
   - Expose dedicated UI routes in `apps/dashboard`: **Raw Products** (`/raw-products`) for catalog discovery, raw ingestion, family review, and on-demand price enrichment, alongside **Templates** (`/templates`) dedicated exclusively to defined/created `BlankTemplate` records.
2. **Deterministic Grouping into `RawProductFamily` Aggregates:**
   - The provider ACL (`GelatoCatalogMapper`) partitions each raw SKU's attributes into **variant-axis attributes** (`GarmentColor`, `GarmentSize`, `MugSize`, `UnifiedPaperFormat`, `PaperFormat`, `Orientation`, `FrameColor`, `PhoneModel`, `Color`, `Size`), **metadata attributes** excluded from identity (`ProductStatus`, `State`, `ProductModel`, `Variable`), and **family-defining attributes** (everything else, e.g., `catalogUid`, `ApparelManufacturer`, `ApparelManufacturerSKU`, `GarmentCategory`, `GarmentSubcategory`, `GarmentCut`, `GarmentQuality`, `GarmentPrint`, `MugMaterial`). Keeping `MugMaterial` as family-defining ensures Ceramic, Porcelain, Enamel, and Stainless Steel mugs appear as distinct families rather than collapsing into one bucket.
   - Variants sharing identical canonical family attributes group deterministically under `(provider, externalFamilyKey)`.
   - Ingesting by `catalog_filter` replaces/soft-discontinues missing variants when syncing the same filter slice; ingesting by explicit `product_uids` merges/unions variants into the matching family without discontinuing previously ingested siblings.
3. **Representative Base Price on Ingest + On-Demand Variant Price Enrichment:**
   - During raw ingestion (`fetchBasePrice: true`), `rawProductIngestionWorkflow` fetches `/prices` for **one representative `productUid` per family** so every family displays a base manufacturing cost immediately without hammering the pricing API.
   - Operators trigger full variant pricing on demand (`POST /v1/raw-product-families/{id}/enrich-prices`), executed via `rawProductPriceEnrichmentWorkflow` in throttled chunks with Temporal retries and multi-market `(country, currency)` merge semantics.
4. **Downstream Publishing & Fulfillment Path for Raw-Originated Products:**
   - Products derived from `RawProductFamily` (in subsequent Pipeline A specs) will publish directly via the **Shopify Admin GraphQL API** (storing each variant's `externalProductUid`) and fulfill paid orders directly via **Gelato Orders API v4** (`POST https://order.gelatoapis.com/v4/orders` using `productUid` + print-ready artwork URL).
5. **Independent Catalog Provider Mode Override (`CATALOG_PROVIDER_MODE`):**
   - Support an optional `CATALOG_PROVIDER_MODE` environment override (`mock` | `sandbox` | `live`, defaulting to `PROVIDER_MODE`) for `catalog-templates` and `catalog-templates-worker` so local developers can run real Gelato v3 read calls while `services/identity` stays in local `mock` auth mode (with JWT `allowMockKey` remaining bound to global `PROVIDER_MODE`).
6. **3-Tier POD Curation Funnel (Discovery → House Blanks → Offers):**
   - **Tier 1 (Live Discovery via List-First Browser):** Query Gelato's catalog live via `POST /v3/catalogs/{catalogUid}/products:search` using POD sourcing presets, family-level paginated search (`limit`, `offset`, `totalFamilies`, `hasMore`), two-phase background card hydration (`hydrate-families`), and default `ProductStatus=activated`. `/raw-products` MUST present a list-first, filtered, and paginated **Supplier Catalog** browser alongside a filtered/paginated **Saved Products** view—grouping matches into **Product Families** (`families[]`) rendered with clean titles, category-matched studio visuals (without external supplier links on mini cards), interactive swatches, true hydrated variant counts, and market base prices—where clicking **Select Product** saves a single vetted family directly without exposing a batch ingestion form UI. Never persist the full 189k+ supplier catalog.
   - **Tier 2 (House Blanks):** Persist only ~10–30 vetted `RawProductFamily` aggregates, filter and paginate saved families via `GET /v1/raw-product-families`, curate specific Color × Size subsets (`isSelectedForOffers` boolean per `RawProductVariant`), inspect target-market availability (`supportedCountries` / `notSupportedCountries`), enrich base prices on demand, and mark ready families `SHORTLISTED`.
   - **Tier 3 (Stage 2 Offers & Drop Kits):** Subsequent Stage 2 specs attach artwork, render mockups, and apply margin pricing across one or multiple `SHORTLISTED` House Blanks (or saved Drop Kits) using only their `isSelectedForOffers: true` variants.
7. **Family-Level Progressive Index & Two-Phase Card Hydration:**
   - Because Gelato v3 caps `products:search` at `100` SKUs/call and returns flat variants (often 70–100 SKUs per family), `GelatoCatalogAdapter` maintains an in-memory 10-minute `familyIndexCache` (`FamilyIndexState`) guarded by a per-query `withIndexLock` mutex. It issues an initial 100-SKU probe followed by parallel waves (`PARALLEL_BATCH_WAVE_SIZE = 4`, `MAX_SCAN_WAVES_PER_PAGE = 8`) until `offset + limit` distinct families are collected or the catalog stream ends (`totalFamilies`), preventing partial single-card pages and cross-page duplicates while keeping combo sizes (`XS S`, `S M`, `M L`, `L XL`, `XL 2XL`, `2XL 3XL`) canonically ordered.
   - Cards immediately render clean search slices and progressively hydrate true total variant counts (`hits.attributeHits.ProductStatus.activated`), full color palettes, GSM/fabric summaries, and representative single-unit market base prices via `POST /v1/providers/{provider}/catalogs/{catalogUid}/hydrate-families` (`15m` server TTL caches, 4-worker bounded concurrency), rendering category-matched studio SVG previews via `ProductFamilyVisual` (since Gelato v3 Catalog API omits product photos).
8. **Authenticated Two-Layer Supplier Read Caching:**
   - Read-only supplier catalog endpoints (`GET /api/catalog/providers/{provider}/catalogs`, `GET /api/catalog/providers/{provider}/catalogs/{catalogUid}`, `POST .../search`, `POST .../hydrate-families`) use an in-memory TTL + singleflight cache in the Next.js BFF (`apps/dashboard/src/lib/bff-catalog-cache.ts`, `30m` for catalog schemas and `10m` for search/hydration, returning `X-Cilqe-Bff-Cache: HIT|MISS|BYPASS`) stacked in front of `GelatoCatalogAdapter` TTL caches. Authentication (`exchangeSessionForInternalJwt`) and `validateOriginParity` run strictly **before** any BFF cache read, and only HTTP `200` read responses are cached (saved DB reads and ingestion mutations always bypass).

## Alternatives Considered

- **Replace `BlankTemplate` completely:** Rejected because operators also define/manage reusable `BlankTemplate` records with print-area offsets and revision tracking, and keeping a dedicated `/templates` page preserves that workflow cleanly.
- **Store flat ungrouped `productUid` rows only:** Rejected because 218k+ SKUs make ungrouped browsing unusable for merchandising curation (selecting a garment style and pricing its size/color matrix).
- **Fetch `/prices` for every ingested variant synchronously during catalog search/ingest:** Rejected due to Gelato rate limits and slow ingestion UX when browsing dozens of variants.

## Consequences & Guardrails

- `.dependency-cruiser.cjs` (`acl-isolation`, `domain-no-outer-layers`, `application-no-infra-or-interfaces`, `no-cross-service-imports`, `dashboard-no-service-imports`) continues to enforce strict Clean Architecture and ACL boundaries.
- `GelatoCatalogAdapter` sets an explicit `User-Agent` header (`cilqe-automation/0.1`) to avoid Cloudflare Error 1010 (`browser_signature_banned`) observed on bare scripted HTTP clients.
- Raw `GET/POST` catalog reads and `/prices` lookups never mutate external Gelato or Shopify state (`INV-SAFE-01`).
