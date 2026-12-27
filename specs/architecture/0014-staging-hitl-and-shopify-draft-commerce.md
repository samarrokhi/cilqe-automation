# ADR 0014: Split `staging-hitl` and `commerce` Contexts for Version-Locked Shopify Draft Publishing

- **Status:** Proposed
- **Date:** 2026-12-21
- **Related Spec:** [013-hitl-review-and-shopify-draft-publish](../features/013-hitl-review-and-shopify-draft-publish/spec.md)

## Context

`cilqe-automation` has completed Stage 1 and Stage 2 of Pipeline A (`Specs 001–012`), leaving `ProductOffer` records dead-ending at `READY_FOR_REVIEW`. Moving offers into Shopify introduces four distinct architectural forces:

1. **Reusable Governance Gate (`INV-HITL-01`, `INV-HITL-02`):** Both Pipeline A (Shopify product publishing) and future Pipeline B (Website, LinkedIn, and Instagram campaigns) must enforce version-locked human approval bound to `(reviewId, version, contentHash)`.
2. **External Media & Template-Less Fulfillment (ADR 0006):** Rendered `MockupAsset` binaries live in local/private MinIO/S3 endpoints unreachable by Shopify's servers, requiring `stagedUploadsCreate` before `productSet`. Because Cilqe bypasses Gelato Ecommerce Templates, Shopify variant creation must atomically persist deterministic `externalProductUid` / `artworkContentHash` / placement bindings so Spec 014 (`orders/paid` → Gelato Orders v4) can fulfill orders reliably.
3. **Incremental Channel Delivery:** Dashboard-first HITL unlocks immediate dev-store validation without blocking on Slack interactive app setup, while keeping the domain model (`ReviewDecision.source`: `'DASHBOARD' | 'SLACK'`) ready for Slack later.
4. **Independent Failure & Safety Boundaries (`INV-SAFE-01`, `INV-SAFE-02`):** External Shopify API credentials, leaky-bucket rate limits, and `DRY_RUN_PUBLISH` enforcement must be isolated from review-audit persistence and upstream merchandising edits.

## Decision

1. **Two Isolated Bounded Contexts (Zero Cross-Service Imports or Cross-Schema FKs):**
   - **`services/staging-hitl`** (`hitl` Postgres schema, port `3005`): Owns `ProductDraft` snapshots (including hydrated `StorefrontListingCopy` and `ProductSizeGuide`), `ReviewItem`, `ReviewVersion`, immutable `ReviewDecision` records, risk-first triage ordering, and anti-rubber-stamping metrics.
   - **`services/commerce`** (`commerce` Postgres schema, port `3006`): Owns `PublishJob`, immutable `PublishReceipt`, and `ShopifyVariantBinding`. Enforces `INV-HITL-01`, `INV-PRINT-03`, and `INV-MERCH-02` gates prior to publishing.
2. **Snapshot-Based `ProductDraft` & Content Hashing:**
   - The Next.js BFF hydrates `ProductOffer` + `CilqeProductTemplate.details` / `sizeGuide` / `skuPrefix` into a self-contained `POST /v1/product-drafts` payload so neither `staging-hitl` nor `commerce` reads `merchandising` tables or imports sibling services.
   - Every edit increments `ReviewVersion`, recomputes SHA-256 `contentHash`, and invalidates prior approvals.
3. **ACL-Isolated Shopify Admin GraphQL Adapter (`productSet` + `stagedUploadsCreate`):**
   - `ShopifyAdminGraphqlAdapter` lives strictly in `services/commerce/src/infrastructure/adapters/shopify/`, using `fetch` against configurable `SHOPIFY_API_VERSION` (default `2025-10`).
   - Uploads deduplicated MinIO WebPs via `stagedUploadsCreate`, upserts products idempotently via `productSet`, maps every variant to its color-matching `mediaId`, writes `cilqe.size_guide` and fulfillment metafields (`cilqe.gelato_product_uid`, `cilqe.artwork_content_hash`, `cilqe.placements_json`), respects `extensions.cost.throttleStatus` backoff, and defaults to Shopify `DRAFT` status under `DRY_RUN_PUBLISH=true` / `SAMPLE_ONLY`.
   - Reads `COMMERCE_PROVIDER_MODE` (falling back to `PROVIDER_MODE`, default `'mock'`).
4. **Durable Temporal Publish Saga (`shopifyPublishWorkflow`):**
   - `services/workflows` + `packages/temporal-contracts` coordinate `fetchApprovedDraft` → `fetchMockupBinaries` → `publishToShopify` → `recordPublishReceipt` so transient Shopify `THROTTLED` / `5xx` failures retry safely without duplicating products.
5. **Planned ADL Updates (Applied Atomically with Service Scaffolding):**
   - Because `tests/architecture/adl.test.ts` enforces bidirectional filesystem sync, `adl/system.adl`, `adl/data/database-topology.adl`, `adl/coupling/integration-coupling.adl`, `adl/structure/staging-hitl.adl`, `adl/structure/commerce.adl`, and `SERVICE_OWNED_SQL_SCHEMAS` will be updated in the same changes as `services/staging-hitl` and `services/commerce` (not before the directories exist).

## Alternatives Considered

- **Option A — Embed HITL and Shopify Publishing Inside `services/merchandising`:** Rejected. Conflates mutable offer/pricing prep with immutable audit approvals and external Shopify API credentials, breaks the pre-provisioned `hitl` and `commerce` schema topology in `infra/postgres/init-schemas.sql`, and blocks clean reuse of `staging-hitl` for Pipeline B campaigns.
- **Option B — Pass Internal MinIO URLs Directly to Shopify `productSet`:** Rejected. Shopify's media ingester cannot reach private/local MinIO endpoints (`http://minio:9000`); `stagedUploadsCreate` works identically in local dev, staging, and production without exposing object storage publicly.
- **Option C — Skip HITL Until Slack App Is Built:** Rejected. Violates P0 invariant `INV-HITL-01` and delays real Shopify dev-store validation behind Slack infrastructure setup.

## Consequences & Guardrails

- **Positive:** Unblocks real Shopify `DRAFT` product previews while keeping `INV-HITL-01..02`, `INV-PRINT-03`, `INV-MERCH-02`, and `INV-SAFE-01..02` intact; lays exact fulfillment bindings required by Spec 014 (Gelato Orders API v4) and reusable HITL infrastructure for Pipeline B campaigns and Slack approvals.
- **Trade-offs:** Adds two lightweight microservices (`staging-hitl`, `commerce`) and a Temporal workflow to `infra/docker-compose.yml` and local development.
- **Enforced Guardrails:**
  - `.dependency-cruiser.cjs` isolates `@shopify/*` inside `infrastructure/adapters/` and blocks cross-service / dashboard-to-service imports.
  - `tests/architecture/adl.test.ts` validates `hitl` and `commerce` schema ownership, zero cross-schema SQL references, quantum membership, and adapter declarations once Steps 3–4 land.
  - `COMMERCE_PROVIDER_MODE=mock` and `DRY_RUN_PUBLISH=true` remain the mandatory defaults across `.env.example`, `docker-compose.yml`, and tests.
