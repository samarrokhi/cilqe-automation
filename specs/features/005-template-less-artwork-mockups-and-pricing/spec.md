# Feature Spec 005: Template-Less Creative Studio, Hybrid Mockup Generation & Retail Pricing Guardrails

- **Status:** Implemented
- **Owner:** Creative / Merchandising / Platform
- **Affected Bounded Contexts:** `catalog-templates`, `creative-studio`, `merchandising`, `workflows`, `dashboard`
- **Related ADRs:** [0006-template-less-creative-studio-and-retail-pricing](../../architecture/0006-template-less-creative-studio-and-retail-pricing.md), [0005-live-product-offers-and-merchandising-context](../../architecture/0005-live-product-offers-and-merchandising-context.md)
- **Auth Dependency:** [002-dashboard-auth](../002-dashboard-auth/spec.md) (`@cilqe/auth` JWT identity & RBAC)
- **Beads Epic:** `cilqe-0z5` (`cilqe-0z5.1` – `cilqe-0z5.7`)

---

## 1. Problem & Goal

Stage 1 ([Spec 004](../004-live-product-offers-and-bundles/spec.md)) established a template-less supply and merchandising foundation: operators browse Gelato Product Catalog API v3 live, load chunked per-SKU base costs, and save `ProductOffer` and `ProductBundle` snapshots carrying concrete `externalProductUid`s in `services/merchandising`. However, two gaps block progressing those Offers and Bundles toward Shopify publishing and Gelato Orders API v4 fulfillment:
1. **Legacy Gelato Template Dead Weight:** `services/catalog-templates`, `services/workflows`, `contracts/`, and `apps/dashboard` still carry `BlankTemplate`, `TemplateIngestionWorkflow`, `CatalogReadinessWorkflow`, `catalog-templates-worker`, and `/templates` UI routes—even though Gelato does not allow creating templates via API and our architecture now bypasses Gelato Templates completely.
2. **Missing Stage 2 Creative & Commercial Layer:** Operators currently cannot upload print-ready artwork, validate 300+ DPI / bleed / safe-zone / DTG transparency rules against internal print-area profiles, generate color-accurate studio and AI lifestyle mockups, set retail prices with gross-margin floor protection (`INV-MERCH-02`), or promote an Offer/Bundle to `READY_FOR_REVIEW`.

### Goal
1. **Retire the Legacy Gelato Templates Layer:** Remove `BlankTemplate`, `BlankTemplateRevision`, `TemplateIngestionRun`, `ProviderTemplateAdapter`, `GelatoTemplateAdapter`, `/v1/blank-templates*`, `/v1/providers/{provider}/ingest-templates`, `/v1/ingestion-runs/{runId}`, `TemplateIngestionWorkflow`, `CatalogReadinessWorkflow`, `catalog-templates-worker`, and `/templates` UI routes, leaving `services/catalog-templates` purely as the stateless/TTL-cached live supplier catalog and pricing service.
2. **Scaffold `services/creative-studio` (`creative` Postgres schema, port `3004`) + `creative-studio-worker`:**
   - Expose 9 baseline category **`PrintProfile`** presets (`t-shirt` front/back, `hoodie` front/back, `mug`, `poster`, `tote`, `phone-case`, `pillow`) plus dynamic per-Offer/Bundle-Item profile resolution (`POST /v1/print-profiles/resolve`) mapped to Gelato Orders API v4 `files[].type` (`'default' | 'back' | 'sleeve_left' | 'sleeve_right' | 'neck_outer' | 'neck_inner'`).
   - Accept artwork uploads (`POST /v1/artwork-packages`) with `sharp` pre-flight validation (`INV-PRINT-01` >= 300 DPI, `INV-PRINT-02` bleed/safe-zone bounds and DTG alpha-channel requirement, sRGB normalization) and immutable content-addressed storage in MinIO/S3 (`INV-CREATIVE-01`).
   - Run **Hybrid Mockup Generation** (`POST /v1/mockup-jobs`) orchestrated by Temporal (`mockupRenderWorkflow`):
     - **Deterministic 2D Studio Compositing** (`SharpMockupCompositorAdapter`): Always generates `1200×1200` WebP mockups (`STUDIO_2D`) for each unique selected `colorHex` onto curated `StudioBlankBase` assets.
     - **Optional Gemini AI Lifestyle Scenes** (`GeminiMockupAdapter`): Uses `@google/genai` (`>= 3.5.0`) Interactions API (`gemini-nano-banana-2.1`, `response_modalities: ['image']`) seeded from the deterministic 2D studio composite + curated scene presets (`minimal-studio-model`, `cafe-tabletop`, `gallery-wall-frame`, `urban-streetwear`), capped at `4` AI scenes per job.
3. **Extend `services/merchandising` with Retail Pricing, Margin Guardrails & Creative Bindings:**
   - Add `status` (`DRAFT` | `READY_FOR_REVIEW`), `pricing` (`UNIFORM` or `PER_VARIANT` for offers; `bundleRetailPriceCents` for bundles), server-computed `marginSummary` enforcing `INV-MERCH-02` (default `3500` bps = `35%`), and `creativeBinding` (`placements[]`, `mockupAssetIds[]`, `primaryMockupAssetId`).
   - Enforce a strict `READY_FOR_REVIEW` transition gate and automatically demote `READY_FOR_REVIEW` -> `DRAFT` whenever variants, supplier base costs (via `refresh-prices`), retail pricing, or creative bindings change.
4. **Build Dashboard Creative & Offer Studio UX:**
   - Remove `/templates` and top-nav link; add `/studio` (**Artwork Library**) and upgrade `/offers/[id]` and `/bundles/[id]` into full Stage 2 workbenches (Artwork placement, Mockup generation & gallery, Retail Pricing & live Margin breakdown, and `Mark Ready for Review`).
5. **Enforce Tier-1 Architecture Guardrails:** Extend `.dependency-cruiser.cjs` and `tests/architecture/architecture.test.ts` to enforce ACL isolation for `@google/genai` and `sharp`.

### Explicit Non-Goals
- HITL review/approval queues (`staging-hitl`), Slack interactive approvals, Shopify Admin GraphQL publishing (`commerce`), or Gelato Orders API v4 submission (covered in Stage 3 spec).
- Text-to-image AI generation of raw print artwork (Stage 2 validates operator-uploaded artwork files and uses Gemini strictly for optional lifestyle mockup photography).
- Renaming the `services/catalog-templates` directory or package name (kept stable to minimize churn).
- Multi-currency conversion or dynamic live carrier shipping-rate queries (Stage 2 uses operator-supplied `estimatedShippingCents` in the Offer/Bundle's locked currency).

---

## 2. Ubiquitous Language & Domain Rules

Terms follow [glossary.md](../../domain/glossary.md) and invariants in [invariants.md](../../domain/invariants.md).

- **`PrintPlacement`:** `'default' | 'back' | 'sleeve_left' | 'sleeve_right' | 'neck_outer' | 'neck_inner'` — canonical print placement key matching Gelato Orders API v4 `files[].type`.
- **`PrintProfile`:** Internal print-surface specification keyed by `(id, category, placement)` containing `name`, `widthInches`, `heightInches`, `minDpi` (`>= 300`), `bleedMarginPx`, `safeMarginPx`, `requireAlpha` (boolean), `defaultFileType`, `source` (`'DYNAMIC_VARIANT' | 'CATEGORY_FALLBACK'`), and optional `derivationNote`. Baseline presets cover 9 category defaults; dynamic per-Offer/Bundle-Item profiles are derived on demand via `POST /v1/print-profiles/resolve` from live Gelato variant `dimensions`, format tokens, and `GarmentPrint` modifiers.
- **`ArtworkPackage`:** Validated, content-addressed source artwork record owned by `services/creative-studio`, holding `id`, `title`, `contentHash` (SHA-256), `storageKey`, `thumbnailKey`, `mimeType` (`image/png | image/jpeg | image/webp`), `widthPx`, `heightPx`, `hasAlpha`, `colorSpace`, `fileSizeBytes`, `compatibleProfileIds[]`, `preflightChecks[]`, `uploadedBy`, `createdAt`.
- **`StudioBlankBase`:** Curated studio blank base definition keyed by `(id, category, view)` holding `title`, `baseImageKey`, `tintMaskKey`, `printZone` (`{ xPx, yPx, widthPx, heightPx, rotationDeg }`), and `outputSizePx` (`1200`).
- **`MockupAsset`:** Rendered product preview (`kind`: `'STUDIO_2D' | 'AI_LIFESTYLE'`, `scenePreset`, `colorHex`, `view`, `contentHash`, `storageKey`, `mimeType: 'image/webp'`, `widthPx`, `heightPx`, `offerId` | `bundleItemId`, `artworkPackageId`, `jobId`, `createdAt`).
- **`MockupRenderJob`:** Tracked Temporal-backed render execution (`jobId`, `workflowId`, `idempotencyKey`, `requestHash`, `targetType`: `'OFFER' | 'BUNDLE_ITEM'`, `targetId`, `status`: `'PENDING' | 'RUNNING' | 'COMPLETED' | 'PARTIAL_SUCCESS' | 'FAILED'`, `items[]`, `requestedBy`, `createdAt`, `updatedAt`).
- **`OfferStatus`:** `'DRAFT' | 'READY_FOR_REVIEW'`.
- **`OfferPricingConfig` / `BundlePricingConfig`:** Commercial configuration storing `strategy` (`'UNIFORM' | 'PER_VARIANT'` on offers; single bundle price on bundles), retail price(s) in integer cents, `estimatedShippingCents`, `channelFeeBps` (default `290` = 2.9%), `fixedChannelFeeCents` (default `30`), and `targetMinMarginBps` (default `3500` = 35%).
- **`MarginSummary`:** Server-computed profitability report containing per-variant (or worst-case bundle) `retailPriceCents`, `unitCostCents`, `estimatedShippingCents`, `channelFeeCents`, `netProfitCents`, `grossMarginBps`, `meetsFloor`, `minMarginBps`, `maxMarginBps`, and `allVariantsMeetFloor`.
- **`OfferCreativeBinding`:** Merchandising snapshot binding `placements[]` (`{ placement, printProfileId, artworkPackageId, artworkContentHash, xOffsetPx, yOffsetPx, scale }`), `mockupAssetIds[]`, and `primaryMockupAssetId`.

### Domain Invariants & Rules
1. **Print Readiness (`INV-PRINT-01` & `INV-PRINT-02`):**
   - `ArtworkPackage` pre-flight computes `requiredWidthPx = ceil(widthInches * minDpi)` and `requiredHeightPx = ceil(heightInches * minDpi)` (`minDpi >= 300`) against each `PrintProfile`.
   - Uploads failing **all** print profiles (e.g., too small for even the smallest profile or missing alpha channel when only DTG profiles match) are rejected with `422 ARTWORK_PREFLIGHT_FAILED` and structured `preflightChecks[]`.
   - Binding an `ArtworkPackage` to a `ProductOffer` or `ProductBundleItem` validates against the target `PrintProfile`: when `CreateMockupRenderJobRequest.printProfile` is provided (for dynamically derived per-Offer/Bundle-Item profiles), `StartMockupRenderJobUseCase` runs `evaluateArtworkPreflight(..., [printProfile])` live (rejecting undersized or non-alpha artwork with `422 ARTWORK_INCOMPATIBLE_WITH_PROFILE` and returning `400 PRINT_PROFILE_MISMATCH` if `printProfile.id !== printProfileId`); otherwise it verifies `compatibleProfileIds` contains the baseline `printProfileId`. Placement coordinates `(xOffsetPx, yOffsetPx, scale)` must stay within safe/bleed bounds (`INV-PRINT-02`).
2. **Content-Addressed Creative Immutability (`INV-CREATIVE-01`):**
   - `ArtworkPackage` files (`artwork/${contentHash}.${ext}`) and `MockupAsset` files (`mockups/${contentHash}.webp`) are stored immutably in MinIO/S3 by SHA-256 `contentHash`. Re-uploading identical bytes with the same idempotency semantics never overwrites an existing object.
   - `DELETE /v1/artwork-packages/{id}` checks `Offer`/`Bundle` references (or BFF blocks deletion if referenced by a `READY_FOR_REVIEW` offer/bundle) and never mutates historical `contentHash` snapshots.
3. **Gross Margin Floor (`INV-MERCH-02`):**
   - Computed strictly in integer cents/basis points on `services/merchandising`:
     - `channelFeeCents = Math.round((retailPriceCents * channelFeeBps) / 10000) + fixedChannelFeeCents`
     - `netProfitCents = retailPriceCents - unitCostCents - estimatedShippingCents - channelFeeCents`
     - `grossMarginBps = retailPriceCents > 0 ? Math.floor((netProfitCents * 10000) / retailPriceCents) : -10000`
   - For `ProductBundle`, worst-case variant cost is `sum(item.quantity * max(item.variants[].unitCostCents))`, ensuring every customer-selectable variant combination satisfies `grossMarginBps >= targetMinMarginBps`.
   - Saving pricing while in `DRAFT` persists the config and returns computed `marginSummary` (including `meetsFloor: false` warnings so operators can iterate), whereas transitioning to `READY_FOR_REVIEW` rejects any below-floor item/variant with `422 MARGIN_BELOW_FLOOR`.
4. **`READY_FOR_REVIEW` Gate & Auto-Demote Rule:**
   - Transitioning an Offer/Bundle to `READY_FOR_REVIEW` (`POST /v1/offers/{id}/status` or `POST /v1/bundles/{id}/status`) requires:
     1. `pricing !== null` and `marginSummary.allVariantsMeetFloor === true`.
     2. Every offer (or every item in a bundle) has a `creativeBinding` with at least a `'default'` placement pointing to a valid `artworkPackageId` + `artworkContentHash`, and a non-null `primaryMockupAssetId` present in `mockupAssetIds[]`.
   - Any mutation to variants (`PATCH`), supplier base prices (`refresh-prices`), pricing (`PUT .../pricing`), or creative bindings (`PUT .../creative`) on a `READY_FOR_REVIEW` Offer or Bundle automatically resets `status` to `'DRAFT'`.
5. **RBAC Matrix (`INV-AUTH-01`):**
   - `viewer`: Read print profiles, studio bases, artwork packages, mockup jobs/assets, and offer/bundle pricing & creative bindings.
   - `operator`: Upload/delete artwork packages, create mockup render jobs, update offer/bundle pricing and creative bindings, transition `DRAFT` <-> `READY_FOR_REVIEW`.
   - `admin`: All `operator` actions + future administrative studio base / profile overrides.

### 2.6 Dynamic Per-Offer Print Profile Resolution
- **`POST /v1/print-profiles/resolve`** in `services/creative-studio` derives per-Offer / per-Bundle-Item print profiles deterministically from live Gelato variant `dimensions`, format/size attributes (`PaperFormat`, `UnifiedPaperFormat`, `CanvasFormat`, `Size`), and placement metadata (`GarmentPrint`, `ColorType`, `printPlacementLabel`), falling back to the category presets (`source: 'CATEGORY_FALLBACK'`) only when no variant dimensions or format tokens are available.
- **`PrintPlacement`** extends to `['default', 'back', 'sleeve_left', 'sleeve_right', 'neck_outer', 'neck_inner']` matching Gelato Orders v4 `files[].type`.
- **`CreateMockupRenderJobRequest`** accepts an optional `printProfile?: PrintProfileDto` so `StartMockupRenderJobUseCase` validates the chosen artwork live against the resolved dynamic profile.

---

## 3. Contract & Schema Changes

### 3.1 JSON Schema (`contracts/jsonschema/domain-primitives.json`) + `scripts/codegen.mjs`
- **Remove Legacy Template Types & Validators:**
  - `BlankTemplateStatus`, `TemplateVariantStatus`, `IngestionRunStatus`, `IngestionItemOutcome`, `RevisionChangeSource`, `MarketPriceDto`, `PreviewAssetDto`, `PrintArea`, `TemplateVariantDto`, `BlankTemplateDto`, `TemplateDiffSummaryDto`, `BlankTemplateRevisionDto`, `IngestTemplatesRequest`, `IngestionItemResultDto`, `IngestionRunDto`, `UpdateBlankTemplateRequest`, and their AJV validators (`validateBlankTemplate`, `validateIngestTemplatesRequest`, `validateUpdateBlankTemplateRequest`).
- **Add Creative Studio & Pricing DTOs:**
  - `PrintPlacement` (`['default', 'back', 'sleeve_left', 'sleeve_right', 'neck_outer', 'neck_inner']`), `PrintProfileSource` (`['DYNAMIC_VARIANT', 'CATEGORY_FALLBACK']`), `PrintProfileDto` (with optional `source` & `derivationNote`), `ResolvePrintProfileVariantDto`, `ResolvePrintProfilesRequest`, `ResolvePrintProfilesResponseDto`, `ArtworkPreflightCheckDto`, `ArtworkPackageDto`, `StudioBlankBaseDto`.
  - `MockupKind` (`['STUDIO_2D', 'AI_LIFESTYLE']`), `MockupScenePreset` (`['minimal-studio-model', 'cafe-tabletop', 'gallery-wall-frame', 'urban-streetwear']`), `MockupAssetDto`, `MockupRenderJobStatus` (`['PENDING', 'RUNNING', 'COMPLETED', 'PARTIAL_SUCCESS', 'FAILED']`), `MockupRenderItemResultDto`, `CreateMockupRenderJobRequest` (with optional `printProfile?: PrintProfileDto`), `MockupRenderJobDto`.
  - `OfferStatus` (`['DRAFT', 'READY_FOR_REVIEW']`), `OfferPricingStrategy` (`['UNIFORM', 'PER_VARIANT']`), `OfferPricingConfigDto`, `VariantMarginDto`, `MarginSummaryDto`, `OfferPlacementBindingDto`, `OfferCreativeBindingDto`, `BundlePricingConfigDto`.
  - Request DTOs & AJV validators: `ResolvePrintProfilesRequest` (`validateResolvePrintProfilesRequest`), `CreateMockupRenderJobRequest`, `UpdateOfferPricingRequest`, `UpdateOfferCreativeRequest`, `UpdateBundlePricingRequest`, `UpdateBundleItemCreativeRequest`, `TransitionOfferStatusRequest`.

### 3.2 OpenAPI
- **`contracts/openapi/catalog-templates.yaml` (v0.5.0):**
  - **Remove:** `/v1/providers/{provider}/ingest-templates`, `/v1/ingestion-runs/{runId}`, `/v1/blank-templates`, `/v1/blank-templates/{id}`, `/v1/blank-templates/{id}/revisions`.
  - **Keep:** `/health`, `GET /v1/providers/{provider}/catalogs`, `GET /v1/providers/{provider}/catalogs/{catalogUid}`, `POST /v1/providers/{provider}/catalogs/{catalogUid}/search`, `POST /v1/providers/{provider}/catalogs/{catalogUid}/hydrate-families`, `POST /v1/providers/{provider}/catalogs/{catalogUid}/family-variants`, `POST /v1/providers/{provider}/prices`.
- **`contracts/openapi/creative-studio.yaml` (v0.2.0, NEW):**
  - `GET /health`
  - `GET /v1/print-profiles` (`viewer`+, optional `?category=`)
  - `POST /v1/print-profiles/resolve` (`viewer`+, `ResolvePrintProfilesRequest` -> `200 ResolvePrintProfilesResponseDto`)
  - `GET /v1/studio-bases` (`viewer`+, optional `?category=`)
  - `POST /v1/artwork-packages` (`operator`+, `multipart/form-data`, `Idempotency-Key` header -> `201 Created` / `200` idempotent replay / `409` conflict / `422 ARTWORK_PREFLIGHT_FAILED`)
  - `GET /v1/artwork-packages` (`viewer`+, paginated `limit`, `offset`, `search`, `profileId`)
  - `GET /v1/artwork-packages/{id}` (`viewer`+)
  - `GET /v1/artwork-packages/{id}/file` & `GET /v1/artwork-packages/{id}/thumbnail` (`viewer`+, streams binary with `Content-Type` and `ETag`)
  - `DELETE /v1/artwork-packages/{id}` (`operator`+)
  - `POST /v1/mockup-jobs` (`operator`+, `Idempotency-Key` header -> `202 Accepted` `MockupRenderJobDto`)
  - `GET /v1/mockup-jobs/{jobId}` (`viewer`+)
  - `GET /v1/mockups` (`viewer`+, filter `?offerId=`, `?bundleItemId=`, `?artworkPackageId=`)
  - `GET /v1/mockups/{id}/image` (`viewer`+, streams WebP binary)
  - `DELETE /v1/mockups/{id}` (`operator`+)
- **`contracts/openapi/merchandising.yaml` (v0.2.0):**
  - Extend `ProductOfferDto` (`status`, `pricing`, `marginSummary`, `creativeBinding`), `ProductBundleItemDto` (`creativeBinding`), and `ProductBundleDto` (`status`, `pricing`, `marginSummary`).
  - Add:
    - `PUT /v1/offers/{id}/pricing` (`operator`+)
    - `PUT /v1/offers/{id}/creative` (`operator`+)
    - `POST /v1/offers/{id}/status` (`operator`+, `422 MARGIN_BELOW_FLOOR` | `CREATIVE_BINDING_INCOMPLETE`)
    - `PUT /v1/bundles/{id}/pricing` (`operator`+)
    - `PUT /v1/bundles/{id}/items/{itemId}/creative` (`operator`+)
    - `POST /v1/bundles/{id}/status` (`operator`+, `422 MARGIN_BELOW_FLOOR` | `CREATIVE_BINDING_INCOMPLETE` | `BUNDLE_EMPTY`)

### 3.3 AsyncAPI (`contracts/asyncapi/events.yaml`)
- **Remove:** `catalog.blank-template.created`, `catalog.blank-template.ingested`, `catalog.blank-template.revision-recorded`, `catalog.template-ingestion.completed`.
- **Add:**
  - `creative.artwork-package.validated` (`ArtworkPackageValidated`)
  - `creative.mockup-job.completed` (`MockupJobCompleted`)
  - `merchandising.offer.ready-for-review` (`OfferReadyForReview`)
  - `merchandising.bundle.ready-for-review` (`BundleReadyForReview`)

### 3.4 Temporal (`packages/temporal-contracts/src/index.ts` & `services/workflows/`)
- **Remove:** `TASK_QUEUES.TEMPLATE_INGESTION`, `TASK_QUEUES.CATALOG_ACTIVITIES`, `TASK_QUEUES.CATALOG_READINESS`, `SIGNALS.APPROVE_TEMPLATE`, `QUERIES.GET_INGESTION_STATUS`, `QUERIES.GET_READINESS_STATUS`, `templateIngestionWorkflow`, `catalogReadinessWorkflow`, and `CatalogTemplateIngestionActivities` / `CatalogActivities`.
- **Add:**
  - `TASK_QUEUES.CREATIVE_RENDERING = 'cilqe-creative-rendering'`
  - `TASK_QUEUES.CREATIVE_ACTIVITIES = 'cilqe-creative-activities'`
  - `QUERIES.GET_MOCKUP_JOB_STATUS = 'getMockupJobStatus'`
  - `MockupRenderWorkflowInput`, `MockupRenderJobProgress`, and `CreativeStudioActivities` (`renderStudioComposite`, `generateAiLifestyleScene`, `recordMockupJobState`), with `MockupRenderWorkflowInput.placement` and `CreativeStudioActivities.renderStudioComposite.placement` typed to the 6-value `PrintPlacement` union.

### 3.5 Database Schema & Migrations
- **`infra/postgres/init-schemas.sql`:** Add `CREATE SCHEMA IF NOT EXISTS creative;`.
- **`services/catalog-templates/drizzle/`:** Add migration dropping `catalog.blank_template_revisions`, `catalog.blank_template_variants`, `catalog.blank_templates`, and `catalog.template_ingestion_runs`.
- **`services/creative-studio/drizzle/0000_creative_studio_init.sql`:**
  - `creative.artwork_packages` (`id` PK, `title`, `content_hash`, `storage_key`, `thumbnail_key`, `mime_type`, `width_px`, `height_px`, `has_alpha`, `color_space`, `file_size_bytes`, `compatible_profile_ids` JSONB, `preflight_checks` JSONB, `idempotency_key` nullable unique, `request_hash`, `uploaded_by`, `created_at`).
  - `creative.mockup_render_jobs` (`job_id` PK, `workflow_id`, `idempotency_key` UNIQUE, `request_hash`, `target_type`, `target_id`, `status`, `requested_by`, `payload` JSONB, `items` JSONB, `created_at`, `updated_at`).
  - `creative.mockup_assets` (`id` PK, `job_id` FK -> `mockup_render_jobs.job_id` `ON DELETE CASCADE`, `kind`, `scene_preset`, `color_hex`, `view`, `content_hash`, `storage_key`, `mime_type`, `width_px`, `height_px`, `offer_id`, `bundle_item_id`, `artwork_package_id`, `created_at`).
- **`services/merchandising/drizzle/0001_offer_bundle_pricing_and_creative.sql`:**
  - Alter `merchandising.product_offers`: add `status text NOT NULL DEFAULT 'DRAFT'`, `pricing jsonb`, `creative_binding jsonb`.
  - Alter `merchandising.product_bundles`: add `status text NOT NULL DEFAULT 'DRAFT'`, `pricing jsonb`.
  - Alter `merchandising.product_bundle_items`: add `creative_binding jsonb`.

### 3.6 Infrastructure & Tier-1 Harness
- **`infra/docker-compose.yml`:**
  - Remove `catalog-templates-worker` (and MinIO/Temporal env vars from `catalog-templates`).
  - Add `creative-studio` (`PORT: 3004`, `${CREATIVE_PORT:-3104}:3004`, `PROVIDER_MODE`, `DATABASE_URL`, `TEMPORAL_ADDRESS`, `S3_*`, `GEMINI_API_KEY`) and `creative-studio-worker`.
  - Add `CREATIVE_SERVICE_URL: http://creative-studio:3004` + `depends_on: creative-studio` to `dashboard`.
- **`.dependency-cruiser.cjs` & `tests/architecture/architecture.test.ts`:**
  - Add `@google/genai` and `sharp` to `domain-no-io-or-frameworks`, `application-no-infra-or-interfaces`, and `acl-isolation` rules, with negative fixture coverage in `tests/architecture/negative-fixtures/`.
- **`apps/dashboard` Next.js BFF Multipart Guardrail:**
  - `apps/dashboard/src/middleware.ts` `config.matcher` excludes `api/` (`'/((?!api/|_next/static|_next/image|favicon.ico).*)'`) and `apps/dashboard/next.config.ts` sets `experimental.proxyClientMaxBodySize: '30mb'` so multipart artwork uploads `>10 MB` (up to `25 MB` `MAX_ARTWORK_BYTES` + multipart framing) are not buffered and truncated at Next.js's default 10 MB middleware limit before reaching `services/creative-studio`.

---

## 4. Edge Cases, Failure Modes & Provider Safety

1. **Idempotency (`INV-SAFE-02`):**
   - `POST /v1/artwork-packages` and `POST /v1/mockup-jobs` require/support `Idempotency-Key` + SHA-256 `request_hash`. Replays with matching hash return the existing `ArtworkPackageDto` (`200`) or `MockupRenderJobDto` (`202`); mismatched payloads return `409 IDEMPOTENCY_KEY_CONFLICT`.
   - `StudioBlankBase` and `ArtworkPackage` writes to MinIO/S3 use content-addressed keys (`artwork/${contentHash}.${ext}`, `mockups/${contentHash}.webp`).
2. **Artwork Pre-Flight Failure Modes (`INV-PRINT-01` / `INV-PRINT-02`):**
   - Reject files exceeding `25 MB` (`413`), unsupported MIME types (`415`), corrupted image headers (`400`), or images failing minimum 300 DPI / alpha requirements across all profiles (`422 ARTWORK_PREFLIGHT_FAILED`).
   - Normalize CMYK/grayscale inputs cleanly to `sRGB` while preserving alpha channels on transparent PNGs/WebPs.
3. **Hybrid Mockup Job Partial Failures & Caps:**
   - `SharpMockupCompositorAdapter` renders deterministic 2D studio composites first (`STUDIO_2D`) for up to `12` unique colors per job.
   - Optional AI lifestyle scenes (`AI_LIFESTYLE`) are capped at `4` per job (`400` if exceeded). If Gemini fails after Temporal retries (`429`/`5xx`/safety filter), `mockupRenderWorkflow` completes as `PARTIAL_SUCCESS` with per-item `errorCode`/`errorMessage`, preserving all rendered `STUDIO_2D` mockups so operators are never blocked.
4. **3-Mode Provider Safety (`INV-SAFE-01`):**
   - **`mock` (default):** Runs real local `sharp` 2D compositing onto bundled studio blank bases and invokes a deterministic local `MockGeminiMockupAdapter` (zero network calls).
   - **`sandbox` / `live`:** Requires `GEMINI_API_KEY` (fails fast at adapter invocation if missing) and calls `@google/genai` `ai.interactions.create({ model: 'gemini-nano-banana-2.1', response_modalities: ['image'], input: [...] })`.
5. **Margin Drift on Base Cost Refresh (`INV-MERCH-02`):**
   - When `POST /v1/offers/{id}/refresh-prices` or `POST /v1/bundles/{id}/refresh-prices` updates variant `unitCostCents` on a `READY_FOR_REVIEW` record, `services/merchandising` recomputes `marginSummary` and automatically resets `status` to `'DRAFT'` so operators re-verify margins before Stage 3 HITL.
6. **Authenticated Asset Proxy & >10 MB Upload Integrity (No Public Bucket Exposure):**
   - Browser clients never talk to MinIO directly. All artwork and mockup images stream through authenticated Next.js BFF `/api/creative/*` routes (validating session + `@cilqe/auth` JWT exchange with `services/creative-studio` plus CSRF `Origin` checks in `proxyAuthenticatedUpstream`).
   - Because Next.js 16 clones & truncates request bodies exceeding `10 MB` when Middleware matches a route, `/api/*` is excluded from `middleware.ts` `config.matcher` (`'/((?!api/|_next/static|_next/image|favicon.ico).*)'`) and `next.config.ts` sets `experimental.proxyClientMaxBodySize: '30mb'`, preventing `Part terminated early due to unexpected end of multipart data` on high-resolution uploads up to `25 MB`.

---

## 5. Acceptance Criteria (Given / When / Then)

- **AC-01 (Legacy Gelato Template Removal):** All `BlankTemplate*`, `TemplateIngestionWorkflow`, `CatalogReadinessWorkflow`, `catalog-templates-worker`, `/v1/blank-templates*`, `/v1/providers/{provider}/ingest-templates`, and `/templates` UI routes are cleanly removed; `catalog.blank_template*` tables are dropped via Drizzle migration; live catalog browsing (`catalogs`, `search`, `hydrate-families`, `family-variants`, `prices`) remains fully functional.
- **AC-02 (Tier-1 Clean Architecture & ACL Guardrails):** `pnpm contracts:lint`, `pnpm contracts:check`, `pnpm arch:check`, and `tests/architecture/architecture.test.ts` pass with zero violations, including new `.dependency-cruiser.cjs` isolation checks proving `@google/genai` and `sharp` cannot be imported outside `infrastructure/adapters/`.
- **AC-03 (`creative-studio` Scaffold & Print Profiles):** `services/creative-studio` passes structural Clean Architecture checks (`AGENTS.md`, `Dockerfile`, 4 layers, `creative` Postgres schema), `GET /v1/print-profiles` returns the 9 baseline category profiles (`t-shirt` front/back, `hoodie` front/back, `mug`, `poster`, `tote`, `phone-case`, `pillow`) mapped to Gelato Orders v4 `files[].type`, and `POST /v1/print-profiles/resolve` derives dynamic per-Offer/Bundle-Item profiles.
- **AC-04 (300-DPI & Alpha Pre-Flight Validation):** Given a `4000×5000` transparent PNG, `POST /v1/artwork-packages` stores the original + thumbnail in MinIO by SHA-256 `contentHash` (`201`) and flags compatible profiles; given a `600×600` low-DPI image or an opaque JPEG evaluated solely against DTG apparel profiles, pre-flight fails with `422 ARTWORK_PREFLIGHT_FAILED` (`INV-PRINT-01` / `INV-PRINT-02`).
- **AC-05 (Idempotent Artwork & Job Submission):** Replaying `POST /v1/artwork-packages` or `POST /v1/mockup-jobs` with the same `Idempotency-Key` and payload returns the existing record; reusing the key with a different payload returns `409 IDEMPOTENCY_KEY_CONFLICT`.
- **AC-06 (Deterministic 2D Studio Compositing):** Given an Offer/Bundle Item with 3 unique `colorHex` swatches and a valid `ArtworkPackage`, `mockupRenderWorkflow` renders 3 color-tinted `STUDIO_2D` `1200×1200` WebP mockups via `sharp`, persists `MockupAsset` records, and streams them via `GET /v1/mockups/{id}/image`.
- **AC-07 (Optional Gemini AI Lifestyle Scenes & Partial Failure Resilience):** Given `aiScenePresets: ['minimal-studio-model']` in `PROVIDER_MODE=mock`, `GeminiMockupAdapter` produces deterministic `AI_LIFESTYLE` mockups with zero outbound HTTP calls; when an AI scene fails in `sandbox`, `STUDIO_2D` assets persist and the job finishes with `status: 'PARTIAL_SUCCESS'`.
- **AC-08 (Temporal Workflow Determinism):** `mockupRenderWorkflow` passes `bundleWorkflowCode` and `@temporalio/testing` unit tests covering `COMPLETED`, `PARTIAL_SUCCESS`, and `GET_MOCKUP_JOB_STATUS` query state.
- **AC-09 (Merchandising Retail Pricing & `INV-MERCH-02` Floor):** Given `PUT /v1/offers/{id}/pricing` (`UNIFORM` or `PER_VARIANT`) or `PUT /v1/bundles/{id}/pricing`, `services/merchandising` computes `channelFeeCents`, `netProfitCents`, and `grossMarginBps`; transitioning to `READY_FOR_REVIEW` with any variant/bundle margin below `targetMinMarginBps` fails with `422 MARGIN_BELOW_FLOOR`.
- **AC-10 (`READY_FOR_REVIEW` Completeness & Auto-Demote):** Transitioning to `READY_FOR_REVIEW` without a `'default'` `ArtworkPackage` placement or `primaryMockupAssetId` fails with `422 CREATIVE_BINDING_INCOMPLETE`; editing variants, refreshing prices, updating retail pricing, or changing creative bindings on a `READY_FOR_REVIEW` record resets `status` to `'DRAFT'`.
- **AC-11 (RBAC Enforcement):** `viewer` receives `403` on artwork upload, mockup job creation, pricing/creative updates, and `status` transitions; `operator`+ succeeds across all Stage 2 workflows.
- **AC-12 (Dashboard Studio & Offer/Bundle Workbench):** Top navigation removes `/templates` and adds **Creative Studio** (`/studio` Artwork Library & baseline category profiles); `/offers/[id]` and `/bundles/[id]` resolve dynamic per-Offer/Bundle-Item profiles (`dynamic-print-profile-card` showing source badge & live artwork compatibility), provide Artwork Placement, 2D + AI Mockup Generation & Gallery, Retail Pricing & live Margin table, and **Mark Ready for Review**; Playwright E2E tests pass.
- **AC-13 (Full Monorepo Verification):** `pnpm verify` exits `0` across contracts, lint, architecture, typecheck, build, and all unit/integration/harness/E2E suites.
- **AC-14 (Dynamic Per-Offer Profile Derivation & Live Job Validation):** Given multi-variant Gelato `dimensions` (e.g. `500×700 mm + 3 mm bleed` poster, `80×96 mm` mug, `4-4_lslv_inlbl` DTG tee) or format tokens (`PaperFormat: 'a3'`), `POST /v1/print-profiles/resolve` returns `DYNAMIC_VARIANT` profiles with placement modifiers; submitting `POST /v1/mockup-jobs` with `printProfile` validates live against those dimensions (`422 ARTWORK_INCOMPATIBLE_WITH_PROFILE` for undersized artwork).
- **AC-15 (Large Multipart Artwork Uploads >10 MB):** Uploading a valid PNG/JPEG between `10 MB` and `25 MB` through `/api/creative/artwork-packages` succeeds end-to-end without Next.js middleware request-body truncation.

---

## 6. Beads Decomposition Checklist

- [x] Spec approved and linked to Beads Epic (`cilqe-0z5` — `specs/features/005-template-less-artwork-mockups-and-pricing/spec.md`)
- [x] Bead 1 (`cilqe-0z5.1`, Contracts & Tier-1 Harness): Update `contracts/`, run `pnpm contracts:codegen`, and extend `.dependency-cruiser.cjs` + `tests/architecture/` for `@google/genai` and `sharp`
- [x] Bead 2 (`cilqe-0z5.2`, Legacy Templates Removal): Remove `BlankTemplate` domain/adapters/routes/migrations from `catalog-templates`, `workflows`, and `/templates` from `dashboard` (blocked by Bead 1)
- [x] Bead 3 (`cilqe-0z5.3`, `services/creative-studio` & Worker): Scaffold service, `creative` Drizzle schema, `PrintProfile` registry, `sharp` pre-flight & 2D compositor, `GeminiMockupAdapter`, MinIO storage, and Temporal activity worker (blocked by Bead 1)
- [x] Bead 4 (`cilqe-0z5.4`, `services/workflows` Mockup Workflow): Implement `mockupRenderWorkflow` and remove `templateIngestionWorkflow` / `catalogReadinessWorkflow` (blocked by Bead 1)
- [x] Bead 5 (`cilqe-0z5.5`, `services/merchandising` Pricing & Creative Bindings): Add `status`, `OfferPricingConfig` / `BundlePricingConfig`, `INV-MERCH-02` margin math, `OfferCreativeBinding`, and auto-demote rules + Drizzle migration (blocked by Bead 1)
- [x] Bead 6 (`cilqe-0z5.6`, `apps/dashboard` Studio & Workbench): Add `/api/creative/*` BFF routes, `/studio` Artwork Library, and Stage 2 Offer/Bundle Studio tabs on `/offers/[id]` & `/bundles/[id]` (blocked by Beads 2, 3, 4, 5)
- [x] Bead 7 (`cilqe-0z5.7`, QA & Verification): Run `qa-verify` (spec traceability, Playwright E2E against `PROVIDER_MODE=mock` services, and `pnpm verify`) (blocked by Bead 6)
