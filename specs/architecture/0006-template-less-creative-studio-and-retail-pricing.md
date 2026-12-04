# ADR 0006: Template-Less Creative Studio, Hybrid Mockup Generation & Retail Pricing Guardrails

- **Status:** Accepted
- **Date:** 2026-12-03
- **Related Spec:** [005-template-less-artwork-mockups-and-pricing](../features/005-template-less-artwork-mockups-and-pricing/spec.md)
- **Supersedes:** [ADR 0002: Provider-Agnostic Template Ingestion & Hybrid Gelato Flow](./0002-provider-agnostic-template-ingestion.md)
- **Extends:** [ADR 0005: Live Product Detail, Chunked Variant Pricing & Merchandising Bounded Context](./0005-live-product-offers-and-merchandising-context.md)

## Context

Gelato does not expose an API to create, update, or list product templates (`https://ecommerce.gelatoapis.com/v1/templates/{templateId}` is read-only, and `POST /v1/stores/{storeId}/products:create-from-template` requires each blank template to be built manually in the Gelato Dashboard UI first).

[ADR 0005](./0005-live-product-offers-and-merchandising-context.md) established a template-less supply and merchandising foundation:
- `services/catalog-templates` provides stateless, TTL-cached browsing and chunked per-SKU pricing against Gelato's Product Catalog API v3 (`https://product.gelatoapis.com/v3`).
- `services/merchandising` persists curated `ProductOffer` and `ProductBundle` snapshots carrying concrete `externalProductUid`s and loaded `unitCostCents`.

However, maintaining the legacy `BlankTemplate` / `TemplateIngestionWorkflow` / `/templates` layer alongside `ProductOffer` / `ProductBundle` splits the platform across two incompatible supply models, keeps unused database tables and Temporal workers alive, and blocks a 100% API-driven pipeline to **Shopify Admin GraphQL** + **Gelato Orders API v4**.

Bypassing Gelato's template layer end-to-end requires `cilqe-automation` to own two capabilities that Gelato Templates previously provided:
1. **Internal Print-Area Specifications (`PrintProfile`):** Gelato Product Catalog API v3 returns empty `contentAreas: []` on apparel and drinkware (exposing physical product `dimensions` and multi-page `/cover-dimensions` only). Our platform must define deterministic printable dimensions, bleed/safe margins, alpha requirements, and Gelato Orders API v4 placement keys (`files[].type`: `'default' | 'back' | 'sleeve_left' | 'sleeve_right' | 'neck_outer' | 'neck_inner'`), deriving exact per-Offer and per-Bundle-Item profiles dynamically from selected Gelato variant `dimensions` and format tokens with baseline category defaults when dimensions are absent.
2. **Product Mockup Generation:** Gelato Product Catalog API v3 returns no product photos or mockup renders. Our platform must generate color-accurate studio mockups and optional lifestyle imagery for Shopify storefronts directly from selected variant `colorHex` swatches and validated artwork.

## Decision

1. **Retire the Legacy Gelato Templates Layer:**
   - Remove `BlankTemplate`, `BlankTemplateRevision`, `TemplateIngestionRun`, `ProviderTemplateAdapter`, `GelatoTemplateAdapter`, `GelatoTemplateMapper`, `/v1/blank-templates*`, `/v1/providers/{provider}/ingest-templates`, `/v1/ingestion-runs/{runId}`, `TemplateIngestionWorkflow`, `CatalogReadinessWorkflow`, `catalog-templates-worker`, and `/templates` UI routes.
   - Retain `services/catalog-templates` (keeping its directory/package name to avoid unnecessary churn) strictly as the stateless/TTL-cached Supplier Catalog & Pricing bounded context.
   - Drop legacy tables `catalog.blank_template_revisions`, `catalog.blank_template_variants`, `catalog.blank_templates`, and `catalog.template_ingestion_runs` via a Drizzle migration.

2. **Introduce `services/creative-studio` Bounded Context (`creative` Schema, Port `3004`):**
   - Scaffold `services/creative-studio` using the standard 4-layer Clean Architecture layout (`domain` / `application` / `infrastructure` / `interfaces`), Fastify HTTP API with `@cilqe/auth` JWT/RBAC (`INV-AUTH-01`), Drizzle ORM targeting the isolated `creative` Postgres schema (added to `infra/postgres/init-schemas.sql`), and a dedicated Temporal activity worker (`creative-studio-worker` on `TASK_QUEUES.CREATIVE_ACTIVITIES`).
   - `services/creative-studio` owns:
     - **`PrintProfile` Registry & Dynamic Per-Offer Resolver:**
       - 9 baseline category defaults (`source: 'CATEGORY_FALLBACK'`) for `t-shirt` (front/back `12"×16"` DTG), `hoodie` (front `12"×14"` / back `12"×16"` DTG), `mug` (`8.5"×3.5"` 11oz wrap), `poster` (`12.25"×18.25"` incl. bleed), `tote` (`12"×12"` DTG), `phone-case` (`3.5"×6.5"`), and `pillow` (`16"×16"`) mapped to Gelato Orders API v4 `files[].type` (`'default' | 'back' | 'sleeve_left' | 'sleeve_right' | 'neck_outer' | 'neck_inner'`).
       - Dynamic per-Offer/Bundle-Item derivation (`POST /v1/print-profiles/resolve`, `source: 'DYNAMIC_VARIANT'`): derives exact dimensions from explicit print-area keys, drinkware `Diameter × Height` wraparound (or `15oz` tokens), DTG apparel/tote smallest-variant fit capped at platen size + `GarmentPrint` placement modifiers (`4-4`, `lslv`/`rslv`, `inlbl`/`outlbl`), and flat-print largest selected variant `Width × Height + bleed` or format tokens (`PaperFormat`, `UnifiedPaperFormat`, `CanvasFormat`, `FrameSize`, `Size`), falling back to category presets only when variant dimensions/tokens are unavailable.
       - `POST /v1/mockup-jobs` accepts an optional `printProfile` so `StartMockupRenderJobUseCase` validates artwork live against dynamically resolved dimensions (`422 ARTWORK_INCOMPATIBLE_WITH_PROFILE`).
     - **`ArtworkPackage`:** Uploaded source artwork validated via `sharp` against `INV-PRINT-01` (`>= 300 DPI` at target print dimensions), `INV-PRINT-02` (bleed/safe-zone bounds and DTG alpha-channel requirement), and sRGB normalization; stored immutably in MinIO/S3 by SHA-256 `contentHash` (`INV-CREATIVE-01`).
     - **`StudioBlankBase`:** Curated blank studio base PNGs + tint masks + calibrated print-zone rectangles per `(category, view)`.
     - **`MockupRenderJob` & `MockupAsset`:** Tracked rendering jobs and content-addressed WebP mockups stored in MinIO/S3 and served to the browser via authenticated Next.js BFF `/api/creative/*` routes.

3. **Hybrid Mockup Generation Pipeline (Deterministic 2D Studio + Optional Gemini AI Lifestyle):**
   - **Deterministic 2D Studio Compositing (always runs, default, \$0 external API cost):** `SharpMockupCompositorAdapter` (isolated under `services/creative-studio/src/infrastructure/adapters/imaging/`) tints curated `StudioBlankBase` assets to each unique selected variant `colorHex`, composites the validated `ArtworkPackage` into the calibrated print zone honoring `(xOffsetPx, yOffsetPx, scale)`, and saves `1200×1200` WebP mockups (`STUDIO_2D`) to MinIO/S3.
   - **Optional AI Lifestyle Scenes (opt-in per job):** `GeminiMockupAdapter` (isolated under `services/creative-studio/src/infrastructure/adapters/gemini/`) uses `@google/genai` (`>= 3.5.0`) via the **Interactions API** (`ai.interactions.create({ model: 'gemini-nano-banana-2.1', response_modalities: ['image'], input: [...] })`), passing the deterministic 2D studio composite as the reference image alongside a curated scene preset prompt (`minimal-studio-model`, `cafe-tabletop`, `gallery-wall-frame`, `urban-streetwear`) so typography and artwork details stay faithful.
   - `GeminiMockupAdapter` strictly obeys `PROVIDER_MODE` (`INV-SAFE-01`): `mock` returns deterministic local image fixtures with zero outbound network calls; `sandbox` / `live` requires `GEMINI_API_KEY` (failing fast if absent), caps AI scenes at `4` per job, and lets Temporal retry transient `429` / `5xx` errors with exponential backoff.
   - Orchestrated via `mockupRenderWorkflow` in `services/workflows` (`TASK_QUEUES.CREATIVE_RENDERING` proxying activities onto `TASK_QUEUES.CREATIVE_ACTIVITIES`).

4. **Extend `services/merchandising` with Retail Pricing, Margin Guardrails (`INV-MERCH-02`), and Creative Bindings:**
   - **`ProductOffer`** gains `status` (`DRAFT` | `READY_FOR_REVIEW`), `pricing` (`OfferPricingConfig`: `UNIFORM` or `PER_VARIANT` retail prices, `estimatedShippingCents`, `channelFeeBps`, `fixedChannelFeeCents`, `targetMinMarginBps`), server-computed `marginSummary` (`MarginSummaryDto`), and `creativeBinding` (`placements[]` binding `artworkPackageId` + placement offsets, `mockupAssetIds[]`, `primaryMockupAssetId`).
   - **`ProductBundle`** gains `status` (`DRAFT` | `READY_FOR_REVIEW`), `pricing` (`BundlePricingConfig`: `bundleRetailPriceCents`, `estimatedShippingCents`, `channelFeeBps`, `fixedChannelFeeCents`, `targetMinMarginBps`), server-computed `marginSummary` (evaluated against worst-case variant unit costs summed across `items[] × quantity`), and per-item `creativeBinding`.
   - `services/merchandising` remains 100% decoupled from `services/creative-studio`, MinIO/S3, `sharp`, and `@google/genai`: it stores IDs, placement coordinates, and computed margin snapshots only, while the Dashboard BFF orchestrates cross-context lookups and uploads.
   - Any mutation to variants, refreshed base unit costs, retail pricing, or creative bindings on a `READY_FOR_REVIEW` Offer or Bundle automatically demotes `status` back to `DRAFT` (or if refreshed supplier base costs push any variant below `targetMinMarginBps`), preventing stale offers from entering Stage 3 HITL.

## Alternatives Considered

- **Keep Gelato Templates (`create-from-template`) alongside `ProductOffer`:** Rejected because manual Gelato Dashboard template setup per blank defeats 100% API-only merchandising and keeps two incompatible product models in `catalog-templates` and `dashboard`.
- **Embed `sharp`, MinIO/S3, and `@google/genai` directly inside `services/merchandising`:** Rejected because it violates [ADR 0005](./0005-live-product-offers-and-merchandising-context.md) bounded-context isolation and couples pricing/offer state to heavy media processing and AI SDKs.
- **AI-only mockup generation without 2D studio compositing:** Rejected because generating every colorway via AI increases cost/latency and risks text or logo distortion without a pixel-accurate 2D studio composite reference.
- **Third-party mockup rendering SaaS API:** Rejected because curated `StudioBlankBase` 2D compositing + Gemini lifestyle scenes cover both studio accuracy and lifestyle photography without adding another external vendor dependency and per-render subscription cost.

## Consequences & Guardrails

- **Tier-1 Harness Update Required During Implementation:** `.dependency-cruiser.cjs` (`domain-no-io-or-frameworks`, `application-no-infra-or-interfaces`, `acl-isolation`) MUST be extended to isolate `@google/genai` and `sharp` strictly inside `services/*/src/infrastructure/adapters/`, with corresponding assertions and negative fixtures in `tests/architecture/architecture.test.ts`.
- **Dashboard Large-Upload Guardrail (`Next.js 16` BFF):** `apps/dashboard/src/middleware.ts` `config.matcher` excludes `api/` (`'/((?!api/|_next/static|_next/image|favicon.ico).*)'`) and `apps/dashboard/next.config.ts` sets `experimental.proxyClientMaxBodySize: '30mb'` so multipart artwork uploads `>10 MB` (up to `25 MB` `MAX_ARTWORK_BYTES`) forward cleanly through `/api/creative/artwork-packages` without middleware truncation, while `proxyAuthenticatedUpstream` continues enforcing session/JWT auth and CSRF `Origin` checks.
- **Stage 3 Readiness:** Every `READY_FOR_REVIEW` `ProductOffer` and `ProductBundle` now holds all data required for Stage 3 (`staging-hitl` approval -> Shopify Admin GraphQL publish -> Gelato Orders API v4 `POST /v4/orders` using `externalProductUid` + `files[]`) without touching the Gelato Dashboard UI.
- **Operational Defaults:** Default margin floor is `3500` bps (`35%`), default Shopify payment/channel fee estimate is `290` bps + `30` cents (`2.9% + $0.30`), and AI lifestyle scenes are capped at `4` per render job unless revised in Spec 005.
