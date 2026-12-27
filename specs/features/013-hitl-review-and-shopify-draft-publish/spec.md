# Feature Spec 013: HITL Review Queue & Shopify Draft Publish Vertical Slice

- **Status:** Draft
- **Owner:** Product / Merchandising / Commerce / Platform
- **Depends On:** [002-dashboard-auth](../002-dashboard-auth/spec.md), [005-template-less-artwork-mockups-and-pricing](../005-template-less-artwork-mockups-and-pricing/spec.md), [007-cilqe-product-template-wizard](../007-cilqe-product-template-wizard/spec.md), [011-blank-spec-reuse-calibration-samples-and-publish-gates](../011-blank-spec-reuse-calibration-samples-and-publish-gates/spec.md)
- **Affected Bounded Contexts:** `staging-hitl`, `commerce`, `workflows`, `dashboard`
- **Related ADRs:** [0014-staging-hitl-and-shopify-draft-commerce](../../architecture/0014-staging-hitl-and-shopify-draft-commerce.md), [0006-template-less-creative-studio-and-retail-pricing](../../architecture/0006-template-less-creative-studio-and-retail-pricing.md)
- **Auth Dependency:** [002-dashboard-auth](../002-dashboard-auth/spec.md) (`@cilqe/auth` JWT identity & RBAC)
- **Beads Epic:** *(pending decomposition — see Section 6)*

---

## 1. Problem & Goal

Stages 1 and 2 (`Specs 001–012`) deliver live Gelato Catalog v3 sourcing, `CilqeProductTemplate` definitions, calibrated blanks, 300+ DPI artwork pre-flight, hybrid 2D + AI mockups, risk-tiered print-spec gates, and margin-guarded `ProductOffer` / `ProductBundle` workbenches. However, **Pipeline A stops at a dead end on `READY_FOR_REVIEW`**:

1. **No Review / Listing Assembly Layer (`INV-HITL-01`):** `ProductOffer` holds pricing, margins, variants, and creative bindings, but carries no storefront SEO title, meta description, URL handle, design-specific product copy, tags/collections, or snapshotted `ProductSizeGuide`. Moreover, `INV-HITL-01` prohibits syncing any `ProductDraft` to Shopify without a persisted `APPROVED` `ReviewDecision` bound to `(reviewId, version, contentHash)`.
2. **No Shopify Publishing Adapter or Media Upload Bridge:** Rendered `MockupAsset` WebP binaries reside in local/private MinIO/S3 (`http://minio:9000`), which Shopify's servers cannot fetch directly. Publishing requires `stagedUploadsCreate` followed by idempotent `productSet` GraphQL mutations.
3. **Template-Less Fulfillment Binding Requirement (ADR 0006):** Because Cilqe bypasses Gelato Ecommerce Templates, Shopify does not automatically know which Gelato `externalProductUid` and print file(s) correspond to a purchased variant. Every published Shopify variant must persist deterministic fulfillment bindings (`sku`, `externalProductUid`, `placementsJson`, `artworkContentHash`) at publish time so Spec 014 (`orders/paid` → Gelato Orders API v4) can fulfill orders without deleting and republishing products.

### Goal
Ship a thin, production-grade **Stage 3 Vertical Slice** taking a `READY_FOR_REVIEW` `ProductOffer` end-to-end into a Shopify dev store as a color-matched **`DRAFT`** product:
1. **`services/staging-hitl` (`hitl` Postgres schema, port `3005`):** Self-contained `ProductDraft` snapshots, storefront SEO/copy authoring, version-locked `ReviewItem` / `ReviewDecision` workflow (`INV-HITL-01`, `INV-HITL-02`), risk-first triage queue, structured rejection reason codes, inline edit-and-approve, and anti-rubber-stamping metrics.
2. **`services/commerce` (`commerce` Postgres schema, port `3006`):** Risk-tiered publish gates (`INV-PRINT-03`, `INV-MERCH-02`), `ShopifyAdminGraphqlAdapter` strictly isolated behind an Anti-Corruption Layer (`INV-SAFE-01`, `INV-SAFE-02`), `stagedUploadsCreate` binary upload deduplicated by `contentHash`, idempotent `productSet` upsert defaulting to Shopify `DRAFT`, immutable `PublishReceipt`, and deterministic `ShopifyVariantBinding` ledger.
3. **Durable Temporal Orchestration (`packages/temporal-contracts/` + `services/workflows`):** `shopifyPublishWorkflow` orchestrating crash-resilient multi-step staging (`fetchApprovedDraft` → `fetchMockupBinaries` → `publishToShopify` → `recordPublishReceipt`).
4. **Dedicated Dashboard Routes (`apps/dashboard`):** Replace the `READY_FOR_REVIEW` dead end on `/offers/[id]` with a **"Prepare Shopify Listing"** CTA leading to `/reviews/new` (template-hydrated listing editor) and `/reviews` (Master-Detail HITL review & Shopify publish queue).

### Explicit Non-Goals
- `ProductBundle` publishing via Shopify Bundles API (deferred to v2; v1 covers single `ProductOffer`s 1:1).
- Slack interactive HITL approval buttons/modals (fast follow-up; `ReviewDecision.source` enum reserves `'DASHBOARD' | 'SLACK'`).
- AI copywriter / automated SEO copy generation (follow-up after [brand-playbook.md](../../domain/brand-playbook.md) is populated).
- Shopify `orders/paid` webhook → Gelato Orders API v4 submission and 1-click Calibration Sample ordering (**Spec 014**).
- Automatic promotion to Shopify `ACTIVE` storefront sales channels before Spec 014 fulfillment is wired.

### North Star & Anti-Gaming Guardrails
- **North Star:** *Weekly Shopify-Staged Catalog Velocity* — distinct `ProductOffer`s passing print pre-flight, `>= 35%` gross-margin floor, HITL approval, and idempotent Shopify `DRAFT` staging with zero mockup-color or SKU-mapping defects.
- **Guardrails:**
  - HITL rubber-stamp alert triggered if `approvalRate > 0.98` or `medianDwellMs < 5000` (when `sampleSize >= 10`).
  - **0** `BLOCKED` (`TIER_3_STRUCTURAL` unverified) or below-floor (`< 3500` bps) publishes.
  - **100%** variant color-to-`mediaId` alignment (`STUDIO_2D` or primary fallback carried through PDP → Cart → Checkout).

---

## 2. Ubiquitous Language & Domain Rules

All terms align with [glossary.md](../../domain/glossary.md) and invariants in [invariants.md](../../domain/invariants.md) (`INV-HITL-01`, `INV-HITL-02`, `INV-PRINT-03`, `INV-MERCH-02`, `INV-SAFE-01`, `INV-SAFE-02`, `INV-AUTH-01`, `INV-AUTH-02`).

### Core Entities & Value Objects
- **`StorefrontListingCopy`:** `{ seoTitle, metaDescription, handle, descriptionHtml, bulletHighlights[], fitSummary?, careInstructions[], tags[], collections[], productType?, vendor?, sizeGuide: ProductSizeGuideDto | null }`
- **`ProductDraft`:** Immutable-per-version listing snapshot assembled from a `READY_FOR_REVIEW` `ProductOffer` (+ hydrated `CilqeProductTemplate.details`, `sizeGuide`, and `skuPrefix`), carrying `id`, `offerId`, `productTemplateId?`, `version`, `contentHash`, `reviewId`, `reviewStatus` (`'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'CHANGES_REQUESTED'`), `listingCopy`, `country`, `currency`, `variants[]`, `pricing`, `marginSummary`, `creativeBinding`, `publishingEligibility`, `unverifiedPrintSpecWarnings[]`, `skuPrefix`, `createdBy`, `createdAt`, `updatedAt`.
- **`ReviewItem`:** Staged approval record bound to a `ProductDraft`, carrying `reviewId`, `draftId`, `offerId`, `currentVersion`, `currentContentHash`, `status`, `triagePriority`, `publishingEligibility`, `minMarginBps`, `submittedBy`, `submittedAt`, `updatedAt`.
- **`ReviewVersion`:** Monotonically increasing integer (`>= 1`) incremented on every `ProductDraft` edit or inline edit-and-approve.
- **`ReviewDecision`:** Immutable audit decision record (`id`, `reviewId`, `version`, `contentHash`, `decision`: `'APPROVE' | 'REJECT' | 'REQUEST_CHANGES'`, `source`: `'DASHBOARD' | 'SLACK'`, `reasonCodes[]`, `notes?`, `reviewerId`, `reviewerRoles[]`, `dwellMs?`, `decidedAt`).
- **`RejectionReasonCode`:** `'LOW_DPI_OR_BLURRY' | 'MISALIGNED_PRINT_ZONE' | 'COLOR_OR_MOCKUP_DEFECT' | 'UNSAFE_MARGIN' | 'COPY_OR_BRAND_VOICE' | 'MISSING_SIZE_GUIDE' | 'IP_OR_TRADEMARK_RISK' | 'PRINT_SPEC_UNVERIFIED' | 'OTHER'`.
- **`ReviewMetricsSummary`:** `{ totalDecisions, approvedCount, rejectedCount, changesRequestedCount, approvalRate, medianDwellMs, rubberStampAlert, sampleSize }`.
- **`PublishTargetStatus`:** `'DRAFT' | 'ACTIVE'`.
- **`PublishJob`:** Tracked Temporal publish execution (`jobId`, `workflowId`, `idempotencyKey`, `requestHash`, `offerId`, `productDraftId`, `reviewId`, `reviewVersion`, `contentHash`, `targetStatus`, `providerMode`, `dryRun`, `status`: `'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED'`, `receiptId?`, `errorCode?`, `errorMessage?`, `requestedBy`, `createdAt`, `updatedAt`).
- **`PublishReceipt`:** Immutable record of a Shopify publish execution (`id`, `jobId`, `provider`: `'shopify'`, `providerMode`, `dryRun`, `shopifyStoreDomain`, `shopifyProductId`, `shopifyAdminUrl`, `handle`, `status`, `targetStatus`, `offerId`, `productDraftId`, `reviewId`, `reviewVersion`, `contentHash`, `idempotencyKey`, `uploadedMediaCount`, `variantCount`, `publishedBy`, `publishedAt`).
- **`ShopifyVariantBinding`:** Deterministic fulfillment mapping (`id`, `shopifyStoreDomain`, `shopifyProductId`, `shopifyVariantId`, `sku`, `offerId`, `productDraftId`, `externalProductUid`, `placementsJson`, `artworkContentHash`, `createdAt`, `updatedAt`).

### Domain Rules & Invariants

1. **Self-Contained Draft Snapshot & Content Hash (`INV-HITL-01`, `INV-HITL-02`):**
   - `ProductDraft` snapshots offer pricing, `marginSummary`, variants, `creativeBinding`, `publishingEligibility`, `unverifiedPrintSpecWarnings[]`, and `StorefrontListingCopy` (auto-hydrated from `CilqeProductTemplate.details`, `sizeGuide`, and `skuPrefix` via the Next.js BFF without cross-service DB joins).
   - `contentHash = sha256(canonicalJson(draftPayload))`, computed deterministically over sorted keys of the listing copy, offer snapshot, pricing, margin summary, creative binding, and publishing eligibility.
   - Any edit via `PATCH /v1/product-drafts/{id}` atomically increments `version`, recomputes `contentHash`, resets `reviewStatus` to `'PENDING_REVIEW'`, and invalidates all prior approvals.

2. **Version-Locked Review Decisions & Anti-Rubber-Stamping:**
   - `POST /v1/reviews/{reviewId}/decisions` requires `{ expectedVersion, expectedContentHash, decision, reasonCodes?, notes?, dwellMs? }`. Any mismatch against the active `(currentVersion, currentContentHash)` returns `409 STALE_REVIEW_VERSION`.
   - `REJECT` and `REQUEST_CHANGES` require at least 1 `RejectionReasonCode`; empty `reasonCodes` returns `422 REASON_CODE_REQUIRED`.
   - `POST /v1/reviews/{reviewId}/edit-and-approve` atomically updates `listingCopy`, increments `version`, recomputes `contentHash`, verifies `expectedVersion` / `expectedContentHash` prior to editing, and persists an `APPROVE` `ReviewDecision` against the **new** `(reviewId, version, contentHash)`.
   - `GET /v1/reviews` defaults to **risk-first triage ordering**:
     1. `BLOCKED` / `TIER_3_STRUCTURAL`
     2. `SAMPLE_ONLY` / `TIER_2_GEOMETRY`
     3. Thin margin (`minMarginBps < 4000`)
     4. Oldest pending SLA
     5. Standard `LIVE_READY`
   - `GET /v1/reviews/metrics` computes `approvalRate`, `medianDwellMs`, and `rubberStampAlert: sampleSize >= 10 && (approvalRate > 0.98 || (medianDwellMs !== null && medianDwellMs < 5000))`.

3. **Storefront Copy & SEO Guardrails ([brand-playbook.md](../../domain/brand-playbook.md)):**
   - `handle` MUST match `^[a-z0-9]+(?:-[a-z0-9]+)*$` (max 120 chars).
   - Emit non-blocking SEO warnings when `seoTitle` is outside `45–65` chars or `metaDescription` is outside `120–155` chars; enforce hard max lengths (`70` / `160`).
   - Carry the snapshotted `ProductSizeGuide` into Shopify product metafield `{ namespace: 'cilqe', key: 'size_guide', type: 'json' }` whenever present.

4. **Risk-Tiered Shopify Publish Gates (`INV-PRINT-03`, `INV-MERCH-02`, `INV-SAFE-01`):**
   - Require a verified `APPROVED` `ReviewDecision` matching the exact `(reviewId, version, contentHash)` (`422 HITL_APPROVAL_REQUIRED` if absent/not approved; `409 APPROVAL_CONTENT_HASH_MISMATCH` if hash/version diverges).
   - Require `marginSummary.allVariantsMeetFloor === true` (`422 MARGIN_BELOW_FLOOR`).
   - Reject `publishingEligibility === 'BLOCKED'` (`422 UNVERIFIED_STRUCTURAL_PRINT_SPEC`).
   - Enforce `COMMERCE_PROVIDER_MODE` (falling back to `PROVIDER_MODE`, default `'mock'`) and `DRY_RUN_PUBLISH` (default `true`):
     - **`mock`:** Zero outbound network calls; emits a deterministic synthetic `gid://shopify/Product/mock-{hash12}` `PublishReceipt` with `dryRun: true` and `targetStatus: 'DRAFT'`.
     - **`sandbox`:** Connects to the configured Shopify dev store (`SHOPIFY_STORE_DOMAIN`, `SHOPIFY_ADMIN_TOKEN`), uploads `MockupAsset` binaries via `stagedUploadsCreate`, executes idempotent `productSet`, and **forces Shopify product `status = 'DRAFT'`** whenever `DRY_RUN_PUBLISH=true` or `publishingEligibility === 'SAMPLE_ONLY'`.
     - **`live`:** Refuses all writes if `DRY_RUN_PUBLISH=true` (`422 DRY_RUN_PUBLISH_ENABLED`); refuses `targetStatus === 'ACTIVE'` if `publishingEligibility === 'SAMPLE_ONLY'` (`422 SAMPLE_ONLY_CANNOT_ACTIVATE`).

5. **Deterministic SKU, Media Binding & Fulfillment Ledger (`INV-SAFE-02`):**
   - Generate deterministic per-variant SKU: `{skuPrefix}-{colorSlug}-{sizeSlug}-{shortHash6}` (where `shortHash6` is the first 6 hex chars of `sha256(externalProductUid)`), normalized uppercase kebab-case.
   - Persist `ShopifyVariantBinding` with `UNIQUE (shopify_store_domain, offer_id, external_product_uid)` and write matching Shopify variant metafields:
     - `cilqe.gelato_product_uid` (`single_line_text_field`)
     - `cilqe.artwork_content_hash` (`single_line_text_field`)
     - `cilqe.placements_json` (`json`)
   - Upload MinIO `MockupAsset` binaries via `stagedUploadsCreate`, deduplicated by `contentHash` within the job, and assign each variant the `mediaId` matching its `colorHex` (`STUDIO_2D` preferred, falling back to `primaryMockupAssetId`) so PDP → Cart → Checkout always displays the selected colorway.
   - Enforce provider-namespaced idempotency key `cilqe:shopify:publish-offer:{offerId}:v{reviewVersion}` with `UNIQUE (provider, idempotency_key)` + `request_hash` (`200` replay on identical request; `409` conflict on divergent payload).

6. **RBAC (`INV-AUTH-01`, `INV-AUTH-02`):**
   - `viewer`: Read-only across `staging-hitl` and `commerce` endpoints.
   - `operator`: Create/edit `ProductDraft`s, submit `ReviewDecision`s / edit-and-approve, trigger `DRAFT`, `mock`, and `sandbox` Shopify publishes.
   - `admin`: All `operator` actions; strictly required for any `live` `ACTIVE` promotion (`403` otherwise).

---

## 3. Contract, Schema, Temporal & Planned ADL Changes

- **JSON Schema (`contracts/jsonschema/domain-primitives.json`) + AJV validators (`scripts/codegen.mjs`):**
  - Add enums: `ReviewStatus`, `ReviewDecisionType`, `ReviewDecisionSource`, `RejectionReasonCode`, `PublishTargetStatus`, `PublishJobStatus`.
  - Add DTOs & Request/Response schemas: `StorefrontListingCopyDto`, `ProductDraftDto`, `CreateProductDraftRequest`, `UpdateProductDraftRequest`, `ReviewItemDto`, `ReviewDecisionDto`, `SubmitReviewDecisionRequest`, `EditAndApproveReviewRequest`, `ReviewMetricsSummaryDto`, `PaginatedReviewsResponseDto`, `PaginatedProductDraftsResponseDto`, `PublishToShopifyRequest`, `PublishJobDto`, `PublishReceiptDto`, `PaginatedPublishReceiptsResponseDto`, `ShopifyVariantBindingDto`, `ShopifyVariantBindingsResponseDto`.
- **OpenAPI:**
  - `contracts/openapi/staging-hitl.yaml` (`0.1.0`):
    - `GET /health`
    - `POST /v1/product-drafts` (`operator`+, `Idempotency-Key`)
    - `GET /v1/product-drafts` (`viewer`+)
    - `GET /v1/product-drafts/{id}` (`viewer`+)
    - `PATCH /v1/product-drafts/{id}` (`operator`+)
    - `GET /v1/reviews` (`viewer`+, risk-first sorting & filters)
    - `GET /v1/reviews/metrics` (`viewer`+)
    - `GET /v1/reviews/{reviewId}` (`viewer`+)
    - `POST /v1/reviews/{reviewId}/decisions` (`operator`+, version-locked)
    - `POST /v1/reviews/{reviewId}/edit-and-approve` (`operator`+, atomic version bump + approve)
  - `contracts/openapi/commerce.yaml` (`0.1.0`):
    - `GET /health`
    - `POST /v1/shopify/publish` (`operator`+, `Idempotency-Key` -> `202` job or `200` idempotent replay)
    - `GET /v1/publish-jobs/{jobId}` (`viewer`+)
    - `GET /v1/publish-receipts` (`viewer`+)
    - `GET /v1/publish-receipts/{id}` (`viewer`+)
    - `GET /v1/shopify/bindings` (`viewer`+, `?offerId=` or `?shopifyProductId=`)
- **AsyncAPI (`contracts/asyncapi/events.yaml`):**
  - Reuse existing `hitl.product-draft.staged` (`ProductDraftStaged`) and `hitl.review-decision.recorded` (`ReviewDecisionRecorded`).
  - Add `commerce.product.published` (`ShopifyProductPublished`: `eventId`, `occurredAt`, `receiptId`, `providerMode`, `dryRun`, `shopifyStoreDomain`, `shopifyProductId`, `targetStatus`, `offerId`, `productDraftId`, `reviewId`, `reviewVersion`, `contentHash`, `variantCount`, `idempotencyKey`).
- **Temporal (`packages/temporal-contracts/` + `services/workflows`):**
  - Add `shopifyPublishWorkflow` input/result contracts and activity interfaces: `fetchApprovedDraft`, `fetchMockupBinaries`, `publishToShopify`, `recordPublishReceipt` (task queue `commerce-publish`).
- **Database Schemas (Strictly Isolated — Zero Cross-Schema FKs):**
  - `services/staging-hitl/drizzle/0000_staging_hitl_init.sql`:
    - `hitl.product_drafts` (`id` PK, `offer_id`, `product_template_id`, `version`, `content_hash`, `review_id`, `review_status`, `listing_copy_json`, `offer_snapshot_json`, `publishing_eligibility`, `unverified_warnings_json`, `idempotency_key` unique, `request_hash`, `created_by`, `created_at`, `updated_at`)
    - `hitl.review_items` (`review_id` PK, `draft_id` FK → `hitl.product_drafts(id)`, `offer_id`, `current_version`, `current_content_hash`, `status`, `triage_priority`, `publishing_eligibility`, `min_margin_bps`, `submitted_by`, `submitted_at`, `updated_at`)
    - `hitl.review_decisions` (`id` PK, `review_id` FK → `hitl.review_items(review_id)`, `version`, `content_hash`, `decision`, `source`, `reason_codes_json`, `notes`, `reviewer_id`, `reviewer_roles_json`, `dwell_ms`, `decided_at`)
  - `services/commerce/drizzle/0000_commerce_init.sql`:
    - `commerce.publish_jobs` (`job_id` PK, `workflow_id`, `provider`, `idempotency_key`, `request_hash`, `offer_id`, `product_draft_id`, `review_id`, `review_version`, `content_hash`, `target_status`, `provider_mode`, `dry_run`, `status`, `receipt_id`, `error_code`, `error_message`, `requested_by`, `created_at`, `updated_at`, `UNIQUE (provider, idempotency_key)`)
    - `commerce.publish_receipts` (`id` PK, `job_id` FK → `commerce.publish_jobs(job_id)`, `provider`, `provider_mode`, `dry_run`, `shopify_store_domain`, `shopify_product_id`, `shopify_admin_url`, `handle`, `status`, `target_status`, `offer_id`, `product_draft_id`, `review_id`, `review_version`, `content_hash`, `idempotency_key`, `uploaded_media_count`, `variant_count`, `published_by`, `published_at`)
    - `commerce.shopify_variant_bindings` (`id` PK, `shopify_store_domain`, `shopify_product_id`, `shopify_variant_id`, `sku`, `offer_id`, `product_draft_id`, `external_product_uid`, `placements_json`, `artwork_content_hash`, `created_at`, `updated_at`, `UNIQUE (shopify_store_domain, offer_id, external_product_uid)`)
- **Planned ADL & Fitness Updates *(applied atomically in Steps 3–4 once service directories exist — see ADR 0014)*:**
  - `adl/system.adl`: declare `Staging HITL Service` (`services/staging-hitl`) and `Commerce Service` (`services/commerce`) with allowed/disallowed dependencies.
  - `adl/data/database-topology.adl`: bind `Hitl Schema` (`hitl`) to `Staging HITL Service` and `Commerce Schema` (`commerce`) to `Commerce Service`.
  - `adl/coupling/integration-coupling.adl`: add `Hitl Quantum`, `Commerce Quantum`, BFF sync edges, `staging-hitl-api` / `commerce-api` OpenAPI contracts, and `Shopify Publish Saga`.
  - `adl/structure/staging-hitl.adl` & `adl/structure/commerce.adl` (declaring `Shopify ACL Adapter AS src/infrastructure/adapters/shopify`).
  - `tests/architecture/adl.test.ts`: add `'staging-hitl': ['hitl']` and `'commerce': ['commerce']` to `SERVICE_OWNED_SQL_SCHEMAS`.
- **Dashboard Routes & WCAG 2.2 AA (`apps/dashboard`):**
  - BFF proxy routes: `/api/hitl/[...path]` and `/api/commerce/[...path]` (server-side EdDSA internal JWT minting via `@cilqe/auth`).
  - Top-nav **Reviews** link in `AppHeader.tsx`.
  - `/offers/[id]`: replace `READY_FOR_REVIEW` dead end with **"Prepare Shopify Listing"** CTA routing to `/reviews/new?offerId={id}`.
  - `/reviews/new`: template-hydrated `ProductDraft` listing editor (SEO title/meta live counters, handle validator, bullets, fit/care, `ProductSizeGuide` preview, variant SKU preview, margin receipt).
  - `/reviews`: Master-Detail HITL queue with risk-first sorting, `j`/`k` keyboard navigation, neutral mid-gray mockup canvas (`#E5E7EB` / `#374151`), side-by-side mockup + print-spec + margin/copy diff, version-lock badge, unobscured sticky decision bar (`>= 24x24` px targets), non-color-only status/risk badges, inline **Edit & Approve**, **Reject + Reason Codes**, **Publish to Shopify (Draft)** action showing `PublishReceipt` + Shopify Admin link, and explicit empty/loading/stale/mock/dry-run/error states.

---

## 4. Edge Cases, Failure Modes & Provider Safety

| Mode (`COMMERCE_PROVIDER_MODE` / `PROVIDER_MODE`) | `DRY_RUN_PUBLISH` | `PublishingEligibility` | Behavior |
| :--- | :---: | :--- | :--- |
| `mock` | `true` or `false` | `LIVE_READY` / `SAMPLE_ONLY` | Zero network calls; synthetic `mock-*` `PublishReceipt` (`targetStatus: 'DRAFT'`, `dryRun: true`) |
| `mock` / `sandbox` / `live` | any | `BLOCKED` | Rejected `422 UNVERIFIED_STRUCTURAL_PRINT_SPEC` |
| `sandbox` | `true` | `LIVE_READY` / `SAMPLE_ONLY` | Uploads to Shopify dev store, forces Shopify `status = 'DRAFT'` |
| `sandbox` | `false` | `SAMPLE_ONLY` | Uploads to Shopify dev store, forces Shopify `status = 'DRAFT'` |
| `sandbox` | `false` | `LIVE_READY` | Uploads to Shopify dev store with requested `targetStatus` (`DRAFT` default) |
| `live` | `true` | any | Rejected `422 DRY_RUN_PUBLISH_ENABLED` |
| `live` | `false` | `SAMPLE_ONLY` + `ACTIVE` | Rejected `422 SAMPLE_ONLY_CANNOT_ACTIVATE` |
| `live` | `false` | `LIVE_READY` | Publishes live (`admin` required for `ACTIVE`) |

- **Stale Version / Race Conditions:** Concurrent edits or double-clicks on `/decisions` or `/edit-and-approve` hit row-level version + `contentHash` checks, returning `409 STALE_REVIEW_VERSION`.
- **Shopify GraphQL Rate Limits & Errors:** Respect `extensions.cost.throttleStatus`; retry `THROTTLED` / transient `5xx` errors with bounded exponential backoff + jitter (max 3 attempts). Surface GraphQL `userErrors` (e.g., duplicate handle or SKU conflict) as structured `422`/`409` domain failures on `PublishJob`.
- **Partial Media Upload Recovery:** Because `stagedUploadsCreate` runs before `productSet`, deduplicate uploads by `contentHash` and persist `PublishJob` state so retries safely finish without orphaned duplicate products.
- **Upstream Offer Drift:** Editing a `ProductOffer` after a `ProductDraft` is created leaves the draft snapshot immutable for auditability; creating a new draft or updating the draft increments `ReviewVersion` and clears prior approval.

---

## 5. Acceptance Criteria (Given / When / Then)

- **AC-01 (Template-Hydrated Draft Assembly):** Given a `READY_FOR_REVIEW` `ProductOffer` linked to a `CilqeProductTemplate`, when an `operator` submits `POST /v1/product-drafts`, then `services/staging-hitl` persists a self-contained `ProductDraft` with `version = 1`, deterministic SHA-256 `contentHash`, snapshotted `StorefrontListingCopy` + `ProductSizeGuide`, and a `PENDING_REVIEW` `ReviewItem`, emitting `hitl.product-draft.staged`.
- **AC-02 (Stale-Version Rejection — `INV-HITL-01` / `INV-HITL-02`):** Given a `ReviewItem` at `version = 2`, when a reviewer submits `POST /v1/reviews/{reviewId}/decisions` with `expectedVersion = 1` or a mismatched `expectedContentHash`, then the service rejects with `409 STALE_REVIEW_VERSION` without mutating review state.
- **AC-03 (Edit Invalidates Approval):** Given an `APPROVED` `ProductDraft` at `version = 1`, when an `operator` edits `listingCopy` via `PATCH /v1/product-drafts/{id}`, then `version` increments to `2`, `contentHash` changes, `reviewStatus` resets to `PENDING_REVIEW`, and any publish attempt referencing `version = 1` fails with `409 APPROVAL_CONTENT_HASH_MISMATCH`.
- **AC-04 (Inline Edit-and-Approve):** Given a `PENDING_REVIEW` `ReviewItem` at `version = 1`, when an `operator` calls `POST /v1/reviews/{reviewId}/edit-and-approve`, then `listingCopy` updates, `version` increments to `2`, `contentHash` recomputes, and an `APPROVED` `ReviewDecision` is atomically recorded against `(reviewId, 2, newContentHash)`.
- **AC-05 (Rejection Reason Codes & Anti-Rubber-Stamping):** Given a `REJECT` or `REQUEST_CHANGES` decision with empty `reasonCodes`, then the API returns `422 REASON_CODE_REQUIRED`; given `>= 10` recorded decisions with `> 98%` approvals or `< 5000ms` median dwell, then `GET /v1/reviews/metrics` returns `rubberStampAlert: true`.
- **AC-06 (Risk-Tiered & Margin Publish Gates):** Given a `ProductDraft` that is unapproved, has `publishingEligibility === 'BLOCKED'`, or has `marginSummary.allVariantsMeetFloor === false`, when `POST /v1/shopify/publish` is called, then `services/commerce` rejects with `422 HITL_APPROVAL_REQUIRED`, `422 UNVERIFIED_STRUCTURAL_PRINT_SPEC`, or `422 MARGIN_BELOW_FLOOR` respectively without invoking Shopify.
- **AC-07 (Mock-Mode Zero-Network Publish):** Given `COMMERCE_PROVIDER_MODE=mock` and an `APPROVED` `LIVE_READY` draft, when `POST /v1/shopify/publish` executes, then zero outbound HTTP calls occur and a deterministic `PublishReceipt` (`dryRun: true`, `targetStatus: 'DRAFT'`) plus `ShopifyVariantBinding` rows are persisted.
- **AC-08 (Sandbox `stagedUploadsCreate` + `productSet` & Bindings):** Given `COMMERCE_PROVIDER_MODE=sandbox` (tested against sanitized fixtures), when publishing an approved draft, then `ShopifyAdminGraphqlAdapter` uploads unique `MockupAsset` binaries by `contentHash` via `stagedUploadsCreate`, executes `productSet` mapping every variant to its matching color `mediaId`, sets `cilqe.size_guide`, `cilqe.gelato_product_uid`, `cilqe.artwork_content_hash`, and `cilqe.placements_json` metafields, and forces `status = 'DRAFT'` when `DRY_RUN_PUBLISH=true` or `SAMPLE_ONLY`.
- **AC-09 (Idempotent Replay & Conflict):** Given a completed publish with `Idempotency-Key: cilqe:shopify:publish-offer:{offerId}:v{version}`, when the exact same request is replayed, then `200` returns the existing receipt without calling Shopify again; when a different payload reuses that key, then `409` is returned.
- **AC-10 (Clean Architecture, ADL & ACL Fitness):** Given the completed `services/staging-hitl` and `services/commerce` services, `pnpm arch:check` and `tests/architecture/adl.test.ts` pass with zero violations, confirming `@shopify/*` and Shopify GraphQL calls remain confined to `services/commerce/src/infrastructure/adapters/shopify/`.
- **AC-11 (Dashboard End-to-End Flow):** Given an authenticated `operator` in `apps/dashboard`, Playwright E2E verifies: `/offers/[id]` → **Prepare Shopify Listing** → `/reviews/new` creates `ProductDraft` → `/reviews` approves (version-locked) → **Publish to Shopify (Draft)** displays the mock `PublishReceipt`.
- **AC-12 (Full Verification Gate):** `pnpm verify` (`contracts:lint`, `contracts:check`, `lint`, `arch:check`, `typecheck`, `build`, and all unit/arch/harness tests) exits `0`.

---

## 6. Beads Decomposition Checklist

- [ ] Spec 013 approved and linked to Beads Epic (`DOLT_ROOT_PATH=/tmp/cilqe-dolt-home bd create "Spec 013: HITL Review & Shopify Draft Publish" --type epic --spec-id specs/features/013-hitl-review-and-shopify-draft-publish/spec.md`)
- [ ] **Contracts bead:** `domain-primitives.json`, `staging-hitl.yaml`, `commerce.yaml`, `events.yaml`, `pnpm contracts:codegen`
- [ ] **`services/staging-hitl` bead** *(blocked by Contracts)*: 4-layer scaffold, Drizzle `hitl` schema, REST API, ADL files, tests
- [ ] **`services/commerce` bead** *(blocked by Contracts)*: 4-layer scaffold, Drizzle `commerce` schema, `ShopifyAdminGraphqlAdapter`, fixtures, ADL files, tests
- [ ] **Temporal & Infra bead** *(blocked by `staging-hitl`, `commerce`)*: `shopifyPublishWorkflow`, `packages/temporal-contracts`, `docker-compose.yml`, `.env.example`
- [ ] **Dashboard `/reviews` bead** *(blocked by `staging-hitl`, `commerce`)*: BFF routes, `/offers/[id]` CTA, `/reviews/new`, `/reviews` Master-Detail queue, WCAG 2.2 AA
- [ ] **QA verification bead** *(blocked by all implementation beads)*: `pnpm verify`, Playwright E2E, sandbox dev-store smoke test
