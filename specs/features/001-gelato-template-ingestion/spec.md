# Feature Spec 001: Gelato Template Ingestion (Provider-Agnostic Supply Foundation)

- **Status:** Superseded by [Spec 005](../005-template-less-artwork-mockups-and-pricing/spec.md) / [ADR 0006](../../architecture/0006-template-less-creative-studio-and-retail-pricing.md)
- **Owner:** Catalog / Platform
- **Affected Bounded Contexts:** `catalog-templates`, `workflows`, `dashboard`
- **Related ADRs:** [0002-provider-agnostic-template-ingestion](../../architecture/0002-provider-agnostic-template-ingestion.md), [0003-dashboard-auth-and-internal-jwt](../../architecture/0003-dashboard-auth-and-internal-jwt.md)
- **Auth Dependency:** [002-dashboard-auth](../002-dashboard-auth/spec.md) (`@cilqe/auth` JWT identity & RBAC)
- **Beads Epic:** `cilqe-di9`

---

## 1. Problem & Goal

Step 1 of Pipeline A (**Product Initialization**) requires blank POD templates (mugs, t-shirts, hoodies, posters, totes, etc.) with verified print-area placement coordinates, variant SKUs/product UIDs, per-market manufacturing base costs, and blank preview imagery. Manually typing Gelato `productUid` strings and print dimensions is error-prone and drifts from vendor specifications. Furthermore, vendor changes (price hikes, removed variants, print-area resizes) must be auditable over time, and ingestion operations must be idempotent across every provider and boundary.

### Goal
Enable operators to ingest POD templates on demand from external print providers—starting with **Gelato** as the first provider—through a **Hybrid Gelato ingestion flow** orchestrated via **split Temporal task queues** (`services/workflows` orchestrating workflows on `cilqe-template-ingestion`, proxying activities to `services/catalog-templates` on `cilqe-catalog-activities`):
1. Trigger on-demand ingestion from `apps/dashboard` (via Next.js BFF Route Handlers `/api/catalog/*`) or HTTP API (`POST /v1/providers/{provider}/ingest-templates`) with `Idempotency-Key` support, one or more `templateIds`, and target market (`country`, `currency`).
2. Fetch template structure, variants, `productUid`s, `previewUrl`, and `imagePlaceholders` from Gelato Ecommerce Templates API (`GET https://ecommerce.gelatoapis.com/v1/templates/{templateId}`).
3. Enrich variant unit base costs from Gelato Product Prices API (`GET https://product.gelatoapis.com/v3/products/{productUid}/prices?country={country}&currency={currency}`), deduplicating lookups across variants and templates within a run and storing multi-market prices keyed by `(country, currency)`.
4. Mirror expiring vendor `previewUrl` assets into MinIO/S3 (`PreviewAsset`) by content hash.
5. Translate external payloads via Anti-Corruption Layers (`GelatoTemplateAdapter` + `GelatoTemplateMapper`) into a generalized, provider-agnostic `BlankTemplate` aggregate (`provider`, `externalTemplateId`, `version`, `contentHash`, `status`, `previewAsset`, `variants[]`), upsert idempotently into PostgreSQL (`catalog` schema), and append an immutable `BlankTemplateRevision` whenever content changes.

### Non-Goals
- Creating or syncing products to Shopify (covered by a subsequent Pipeline A spec).
- Generating AI artwork, batch photo normalization, or multi-angle mockups (`creative-studio`).
- Gelato order placement or fulfillment webhooks.
- Scheduled/periodic background template polling (can reuse `TemplateIngestionWorkflow` later).
- Implementing additional POD providers (Printful, Printify) in this spec beyond defining the provider-agnostic `ProviderTemplateAdapter` port, domain model, and provider-namespaced idempotency rules.

---

## 2. Ubiquitous Language & Domain Rules

Terms follow [glossary.md](../../domain/glossary.md) and invariants in [invariants.md](../../domain/invariants.md).

### Provider-Agnostic `BlankTemplate` Model
Generalizes the bootstrap `BlankTemplate` aggregate so Gelato is the first implementation behind a uniform domain model:
- **`provider` (`ProviderId`):** `'gelato'` in v1 (extensible adapter registry).
- **`externalTemplateId`:** Provider's canonical template identifier (unique per `(provider, externalTemplateId)`).
- **`category`:** Extensible category identifier inferred heuristically from Gelato `productUid` / `templateName` / `title` (e.g., `'mug'`, `'t-shirt'`, `'hoodie'`, `'poster'`, `'tote'`, `'phone-case'`, `'pillow'`, with `'uncategorized'` fallback so ingestion never fails on new vendor blank types). Operators MUST confirm/assign a non-`'uncategorized'` category before transitioning `DRAFT`/`NEEDS_REVIEW` -> `ACTIVE`.
- **`version` & `contentHash`:** Monotonically increasing `version` (starting at `1`) paired with a canonical SHA-256 `contentHash` over normalized template metadata, `status`, `previewAsset`, `variants[]`, `prices[]`, and `printAreas[]`, plus `lastSyncedAt`.
- **`status` (`BlankTemplateStatus`):** `'DRAFT' | 'ACTIVE' | 'NEEDS_REVIEW' | 'ARCHIVED'`.
  - Newly ingested templates start in `'DRAFT'` so an operator can review category mapping, verify preview imagery, and adjust `xOffsetPx` / `yOffsetPx` / `bleedMarginPx` / `safeMarginPx` before activating (`'ACTIVE'`) for Pipeline A artwork/mockup generation.
  - Re-ingesting an existing `'ACTIVE'` template preserves `'ACTIVE'` status and operator placement overrides **unless** `breakingPrintChange: true` is detected (shrunk print area, renamed `placeholderName`, or discontinued variant), in which case status **auto-demotes `'ACTIVE'` -> `'NEEDS_REVIEW'`** and emits `BlankTemplateRevisionRecorded`.
- **`previewAsset` (`PreviewAsset | null`):** `{ sourceUrl, storageKey, contentHash, mimeType }` stored in MinIO/S3 so temporary vendor signed URLs never break Dashboard previews.
- **`variants` (`TemplateVariant[]`):** Non-empty collection of `{ id, externalVariantId, externalProductUid, status: 'ACTIVE' | 'DISCONTINUED', title, options: Record<string, string>, prices: MarketPrice[], printAreas: PrintCoordinates[] }`.
  - **`prices` (`MarketPrice[]`):** Per-market pricing `{ country, currency, unitCostCents }` keyed by `(country, currency)` so ingesting `US/USD` and `DE/EUR` coexists and merges cleanly without overwriting other markets.
  - **Soft-Deactivation:** If a previously ingested `externalVariantId` disappears from the vendor payload on re-ingestion, mark that variant `status: 'DISCONTINUED'` (never hard-delete), record it in `diffSummary.variantsRemoved`, and flag `breakingPrintChange: true`.
- **`PrintArea` (`PrintCoordinates`):** Extends `@cilqe/domain-primitives` `PrintCoordinates` with `placeholderName` (e.g., `"ImageFront"`, required downstream by Gelato `products:create-from-template`), `name` (`"front"`, `"back"`, `"wraparound"`), physical dimensions converted from Gelato millimeters (`widthMm / 25.4`, `heightMm / 25.4`), `minDpi >= 300` (`INV-PRINT-01`), `xOffsetPx`, `yOffsetPx`, `bleedMarginPx`, and `safeMarginPx` (`INV-PRINT-02`).

### Template Change Log & Revision History (`INV-CAT-01`)
- **`BlankTemplateRevision`:** Append-only snapshot and structured diff recorded in `catalog.blank_template_revisions` whenever a `BlankTemplate` is created or its canonical `contentHash` changes (via `INGESTION`, `OPERATOR_EDIT`, or `STATUS_CHANGE`).
- **Actor Auditing (`INV-AUTH-01`):** `actorId` on `OPERATOR_EDIT` / `STATUS_CHANGE` revisions and ingestion runs comes strictly from the verified `@cilqe/auth` internal JWT `sub` claim (never untrusted headers).
- **No-Op Re-Ingestion Detection:** Re-ingestion computes `newContentHash` *after* merging preserved operator placement overrides and merging per-market prices.
  - If `newContentHash === existing.contentHash`: do **not** increment `version` and do **not** append a revision row; update `lastSyncedAt` only and record the run item outcome as **`UNCHANGED`**.
  - If `newContentHash !== existing.contentHash`: increment `version`, append a `BlankTemplateRevision` row containing the full `snapshot` (`BlankTemplateDto`), `changeSource`, `actorId` / `runId`, structured `diffSummary` (`priceChanges`, `variantsAdded`, `variantsRemoved`, `printAreaChanges`, `placementOverrideChanges`, `statusChange`), and `breakingPrintChange` boolean, and emit **`BlankTemplateRevisionRecorded`**.

### Provider-Wide Idempotency Architecture (`INV-SAFE-02`)
All idempotency keys and uniqueness constraints are explicitly namespaced by `provider` (via `buildProviderIdempotencyKey(...)` in `@cilqe/domain-primitives`) so multiple providers can never collide:
1. **Trigger Layer (HTTP / `IngestionRun`):** `POST /v1/providers/{provider}/ingest-templates` accepts an `Idempotency-Key` header (auto-generated server-side if omitted) enforced by `UNIQUE (provider, idempotency_key)` + `request_hash` on `catalog.template_ingestion_runs`. Replaying the same `(provider, idempotencyKey)` with an identical `request_hash` returns the existing `IngestionRunDto` (`202 Accepted`); reusing the key with a different payload returns `409 Conflict` (`IDEMPOTENCY_KEY_CONFLICT`).
2. **Batch & Quota Layer:** Deduplicate `templateIds` within an ingestion request and deduplicate price lookups by `(provider, externalProductUid, country, currency)` across the entire run.
3. **Concurrent In-Flight Layer (Serialize & Wait):** Execute each template sync via a deterministic child workflow ID (`template-sync:${provider}:${externalTemplateId}`) and serialize DB upserts with a transaction-scoped `SELECT ... FOR UPDATE` on `(provider, external_template_id)` so overlapping runs wait and converge cleanly on the latest version without dropping operator overrides.
4. **Storage & Event Layer:** Mirror preview images to content-addressed object keys (`blanks/${provider}/${externalTemplateId}/${contentHash}.${ext}`) and tag emitted integration events with deterministic idempotency keys (`cilqe:${provider}:template:${externalTemplateId}:v${version}`).

### Ports, Task Queues & Anti-Corruption Layers (Clean Architecture)
- **`ProviderTemplateAdapter` & `AssetMirrorPort` (in `services/catalog-templates/src/domain/ports/`):** Pure domain ports with zero vendor/S3 imports.
- **`GelatoTemplateAdapter` & `GelatoTemplateMapper` (strictly in `services/catalog-templates/src/infrastructure/adapters/gelato/`):** Sole place allowed to know Gelato's `X-API-KEY` header, `ecommerce.gelatoapis.com` / `product.gelatoapis.com` URLs, `imagePlaceholders`, and `/prices` JSON shapes.
- **`MinioAssetMirrorAdapter` (strictly in `services/catalog-templates/src/infrastructure/adapters/storage/`):** Sole place allowed to import `@aws-sdk/client-s3`.
- **Split Temporal Task Queues:** `services/workflows` hosts Workflow workers on `TASK_QUEUES.TEMPLATE_INGESTION` (`cilqe-template-ingestion`) and proxies activities onto `TASK_QUEUES.CATALOG_ACTIVITIES` (`cilqe-catalog-activities`) hosted by `services/catalog-templates/src/interfaces/temporal/`. Both services depend solely on `@cilqe/temporal-contracts` — zero cross-service imports.

### RBAC Matrix (via `@cilqe/auth`)
- **`viewer`:** `GET /v1/blank-templates*`, `GET /v1/blank-templates/{id}/revisions`, `GET /v1/ingestion-runs/{runId}`.
- **`operator`:** `POST /v1/providers/{provider}/ingest-templates` (with `overwritePlacementOverrides: false`), `PATCH /v1/blank-templates/{id}` (`DRAFT`/`NEEDS_REVIEW` <-> `ACTIVE`, category & placement edits).
- **`admin`:** All `operator` actions + `overwritePlacementOverrides: true` and `status: 'ARCHIVED'`.

### Domain & Integration Events
- **`BlankTemplateIngested`:** Emitted on create/update (`templateId`, `provider`, `externalTemplateId`, `version`, `variantCount`, `isNew`, `idempotencyKey`).
- **`BlankTemplateRevisionRecorded`:** Emitted whenever a new revision is appended (`templateId`, `provider`, `version`, `changeSource`, `breakingPrintChange`, `demotedToNeedsReview`, `contentHash`, `idempotencyKey`).
- **`TemplateIngestionCompleted`:** Emitted when an `IngestionRun` finishes (`runId`, `provider`, `status`, `createdCount`, `updatedCount`, `unchangedCount`, `failedCount`).

---

## 3. Contract & Schema Changes

### 3.1 JSON Schema (`contracts/jsonschema/domain-primitives.json`)
- Add `ProviderId` (`["gelato"]`), `BlankTemplateStatus` (`["DRAFT", "ACTIVE", "NEEDS_REVIEW", "ARCHIVED"]`), `TemplateVariantStatus` (`["ACTIVE", "DISCONTINUED"]`), `IngestionRunStatus` (`["PENDING", "RUNNING", "COMPLETED", "PARTIAL_SUCCESS", "FAILED"]`), `IngestionItemOutcome` (`["CREATED", "UPDATED", "UNCHANGED", "FAILED"]`), `RevisionChangeSource` (`["INGESTION", "OPERATOR_EDIT", "STATUS_CHANGE"]`).
- Update `PrintArea` to include required `placeholderName` (`string`, `minLength: 1`).
- Add `MarketPriceDto` (`{ country, currency, unitCostCents }`), `PreviewAssetDto`, and `TemplateVariantDto` (`{ id, externalVariantId, externalProductUid, status, title, options, prices, printAreas }`).
- Evolve `BlankTemplateDto` to `{ id, provider, externalTemplateId, version, contentHash, name, category, status, previewAsset, variants, lastSyncedAt, createdAt, updatedAt }`.
- Add `TemplateDiffSummaryDto` and `BlankTemplateRevisionDto` (`id`, `templateId`, `version`, `changeSource`, `actorId`, `runId`, `contentHash`, `breakingPrintChange`, `diffSummary`, `snapshot`, `createdAt`).
- Add `IngestTemplatesRequest` (`templateIds` non-empty array max 50, `country` ISO-3166-1 alpha-2 default `"US"`, `currency` ISO-4217 default `"USD"`, `overwritePlacementOverrides` boolean default `false`).
- Add `IngestionItemResultDto` and `IngestionRunDto` (`runId`, `workflowId`, `provider`, `idempotencyKey`, `requestedBy`, `status`, `items`).

### 3.2 OpenAPI (`contracts/openapi/catalog-templates.yaml`)
- `POST /v1/providers/{provider}/ingest-templates` (`operator`/`admin`; `admin` required when `overwritePlacementOverrides: true`; supports `Idempotency-Key` header) -> `202 Accepted` returning `IngestionRunDto`, `400`/`401`/`403`/`409`.
- `GET /v1/ingestion-runs/{runId}` (`viewer`+) -> `200 OK` returning `IngestionRunDto`, `404` if unknown.
- `GET /v1/blank-templates` (`viewer`+, optional `?provider=` and `?status=` filters).
- `GET /v1/blank-templates/{id}` (`viewer`+) -> `200 OK` `BlankTemplateDto`, `404` if not found.
- `PATCH /v1/blank-templates/{id}` (`operator`+; `admin` for `ARCHIVED`) -> `200 OK`, rejects `status: 'ACTIVE'` with `400` if `category === 'uncategorized'`, records `OPERATOR_EDIT` / `STATUS_CHANGE` revision attributed to JWT `sub`.
- `GET /v1/blank-templates/{id}/revisions` (`viewer`+) -> `200 OK` `{ items: BlankTemplateRevisionDto[] }` ordered `version DESC`.

### 3.3 AsyncAPI (`contracts/asyncapi/events.yaml`)
- Add `BlankTemplateIngested`, `BlankTemplateRevisionRecorded`, and `TemplateIngestionCompleted` message schemas under `catalog.*` channels.

### 3.4 Temporal Contracts (`packages/temporal-contracts/src/index.ts`)
- Add `TASK_QUEUES.TEMPLATE_INGESTION = 'cilqe-template-ingestion'` and `TASK_QUEUES.CATALOG_ACTIVITIES = 'cilqe-catalog-activities'`.
- Add `QUERIES.GET_INGESTION_STATUS = 'getIngestionStatus'`.
- Define `TemplateIngestionWorkflowInput`, `TemplateSyncChildWorkflowInput`, `TemplateIngestionStatus`, and `CatalogTemplateIngestionActivities` (`fetchAndNormalizeProviderTemplate`, `fetchProductUnitPrices`, `mirrorPreviewAsset`, `upsertIngestedBlankTemplate`, `recordIngestionRunState`).

### 3.5 Database Schema & Migrations (`services/catalog-templates`, `catalog` schema)
- Configure `drizzle-kit` SQL migrations in `services/catalog-templates/drizzle/` while keeping `InMemoryBlankTemplateRepository` (+ in-memory revision/run stores) when `DATABASE_URL` is unset so `pnpm verify` stays fast and Docker-free, plus an opt-in Postgres integration suite runnable against `infra/docker-compose.yml`:
  - `catalog.blank_templates`: `id` (PK), `provider`, `external_template_id`, `version`, `content_hash`, `name`, `category`, `status`, `preview_asset` (JSONB nullable), `last_synced_at`, `created_at`, `updated_at`, `UNIQUE (provider, external_template_id)`.
  - `catalog.blank_template_variants`: `id` (PK), `template_id` (FK -> `catalog.blank_templates.id` `ON DELETE CASCADE`), `external_variant_id`, `external_product_uid`, `status` (`'ACTIVE' | 'DISCONTINUED'`), `title`, `options` (JSONB), `prices` (JSONB array of `MarketPrice`), `print_areas` (JSONB), `UNIQUE (template_id, external_variant_id)`.
  - `catalog.blank_template_revisions`: `id` (PK), `template_id` (FK -> `catalog.blank_templates.id` `ON DELETE CASCADE`), `version`, `change_source`, `actor_id` (nullable), `run_id` (nullable), `content_hash`, `breaking_print_change`, `diff_summary` (JSONB), `snapshot` (JSONB), `created_at`, `UNIQUE (template_id, version)`.
  - `catalog.template_ingestion_runs`: `run_id` (PK), `workflow_id`, `provider`, `idempotency_key`, `request_hash`, `requested_by`, `country`, `currency`, `status`, `requested_template_ids` (JSONB), `item_results` (JSONB), `created_at`, `updated_at`, `UNIQUE (provider, idempotency_key)`.

---

## 4. Edge Cases, Failure Modes & Provider Safety

1. **Batch Partial Failure Isolation:** Submitting `[id1, id2, id3]` where `id2` returns `404` must NOT abort `id1` or `id3`. `TemplateIngestionWorkflow` catches per-template errors, records `{ externalTemplateId: id2, outcome: "FAILED", errorCode: "PROVIDER_TEMPLATE_NOT_FOUND" }`, and finalizes the run as `PARTIAL_SUCCESS` (or `FAILED` if all fail).
2. **Retryable vs. Non-Retryable Provider Errors:**
   - HTTP `429` (rate limit) and `5xx` / network timeouts: retryable via Temporal activity backoff (e.g., initial 2s, coefficient 2, max 5 attempts).
   - HTTP `400`, `401`, `403`, `404`, and malformed payload/missing print areas: wrapped as non-retryable `ApplicationFailure` so invalid IDs or bad API keys fail immediately.
3. **Price Lookup Deduplication, Rounding & Multi-Market Merge:**
   - Deduplicate `/v3/products/{productUid}/prices` lookups by `(provider, externalProductUid, country, currency)` across variants and templates within a single ingestion run.
   - Select the `quantity === 1` price entry (or lowest available `quantity` tier if `1` is absent). Convert float `price` safely to integer cents (`Math.round(price * 100)`). Reject the template if any variant returns an empty price list or mismatched currency.
   - Merging a new market (`DE/EUR`) into an existing variant preserves its `US/USD` price entry while updating or inserting the `(DE, EUR)` entry.
4. **Print Area Dimension, Category & DPI Validation (`INV-PRINT-01`, `INV-PRINT-02`):**
   - Gelato `imagePlaceholders[].width` and `height` are in millimeters; convert via `Number((mm / 25.4).toFixed(2))`.
   - Default ingested print areas to `minDpi: 300`, `xOffsetPx: 0`, `yOffsetPx: 0`, `bleedMarginPx: 0`, `safeMarginPx: 0` unless operator overrides exist. Reject placeholders with `width <= 0` or `height <= 0`, or variants with zero placeholders.
   - Infer category heuristically with `'uncategorized'` fallback; forbid activating (`DRAFT`/`NEEDS_REVIEW` -> `ACTIVE`) while `category === 'uncategorized'`.
5. **Expiring Preview URL Mirroring:**
   - Download `previewUrl` into MinIO/S3 under content-addressed key `blanks/{provider}/{externalTemplateId}/{contentHash}.{ext}`, validating `image/*` MIME type and `<= 15 MB` content size.
   - If `previewUrl` is missing or unreachable after retries, log a structured warning and persist `previewAsset: null` rather than dropping valid variant/print-area data.
6. **Concurrent Overlap, Breaking Change Demotion & Override Preservation (`INV-CAT-01`, `INV-SAFE-02`):**
   - Overlapping syncs for `(provider, externalTemplateId)` serialize and wait via deterministic child workflow ID (`template-sync:${provider}:${externalTemplateId}`) + DB transaction `SELECT ... FOR UPDATE`.
   - Re-ingestion updates vendor fields while preserving `id` and operator-edited `xOffsetPx`, `yOffsetPx`, `bleedMarginPx`, `safeMarginPx` matched by `(externalVariantId, placeholderName)` unless `overwritePlacementOverrides: true`.
   - Missing variants soft-transition to `status: 'DISCONTINUED'`. Any shrunk print area, changed `placeholderName`, or discontinued variant sets `breakingPrintChange: true` and auto-demotes `'ACTIVE'` -> `'NEEDS_REVIEW'`.
   - Unchanged `contentHash` produces `outcome: "UNCHANGED"` with zero version bump or revision row.
7. **3-Mode Provider Safety (`INV-SAFE-01`):**
   - **`mock` (default):** Uses `MockGelatoTemplateAdapter` backed by sanitized fixtures in `services/catalog-templates/fixtures/` (happy-path mug, multi-variant apparel, `404` missing template, `429` rate-limit simulation) and an offline stub `AssetMirrorPort` — zero network calls.
   - **`sandbox` / `live`:** Calls real Gelato read endpoints (`X-API-KEY: $GELATO_API_KEY`) and MinIO/S3 (`S3_ENDPOINT`, `S3_BUCKET`). Missing `GELATO_API_KEY` fails fast with a clear configuration error.

---

## 5. Acceptance Criteria (Given / When / Then)

- **AC-01 (Clean Arch & Split Task Queues):** Given `services/catalog-templates` and `services/workflows`, `src/domain/` defines `ProviderTemplateAdapter`, `AssetMirrorPort`, and the provider-agnostic `BlankTemplate` aggregate with zero Gelato/S3/Fastify/Drizzle imports, and `services/workflows` communicates with `catalog-templates` activities strictly via `TASK_QUEUES.CATALOG_ACTIVITIES` + `@cilqe/temporal-contracts` (`pnpm arch:check` passes).
- **AC-02 (Gelato ACL Mapping & Category Inference):** Given sanitized Gelato fixtures matching `GET /v1/templates/{id}` and `GET /v3/products/{productUid}/prices`, `GelatoTemplateMapper` converts mm to inches (`mm / 25.4`), preserves `placeholderName`, sets `minDpi >= 300`, rounds `unitCostCents` via `Math.round(price * 100)`, infers known categories or `'uncategorized'`, and blocks activating `'uncategorized'` templates.
- **AC-03 (Price Deduplication & Multi-Market Merge):** Given 4 variants sharing 2 distinct `productUid`s, only 2 `/prices` calls execute per `(country, currency)`; re-ingesting with `(DE, EUR)` after `(US, USD)` preserves both market prices on each variant.
- **AC-04 (Invalid Payload Rejection):** Given empty `imagePlaceholders`, non-positive dimensions, or empty `/prices` response, ingestion rejects that template with a typed `DomainError` and writes no partial template/variant/revision rows.
- **AC-05 (Preview Asset Mirroring):** Given a template with a `previewUrl`, preview bytes are mirrored via `AssetMirrorPort` to `blanks/{provider}/{externalTemplateId}/{contentHash}.{ext}` and `previewAsset` stores `{ sourceUrl, storageKey, contentHash, mimeType }` (missing/failing `previewUrl` stores `previewAsset: null` with a warning).
- **AC-06 (Idempotent Re-Ingestion & Override Preservation):** Given an existing `'ACTIVE'` `BlankTemplate` with operator-customized `bleedMarginPx: 36` and `safeMarginPx: 75`, non-breaking re-ingestion (`overwritePlacementOverrides: false`) preserves `'ACTIVE'` status and `36`/`75` margins; `overwritePlacementOverrides: true` (requiring `admin` role) resets placement margins to defaults.
- **AC-07 (Batch Isolation & Failure Semantics):** Given `TemplateIngestionWorkflow` invoked with `['valid-mug', 'missing-id']`, `missing-id` fails non-retryably (`404`), `valid-mug` succeeds, `getIngestionStatusQuery` reports `PARTIAL_SUCCESS`, and `429`/`5xx` trigger activity retries.
- **AC-08 (Temporal Determinism & Offline Tests):** Given `services/workflows`, `TemplateIngestionWorkflow` passes `bundleWorkflowCode` determinism checks and offline unit/activity tests via `@temporalio/testing`.
- **AC-09 (Authenticated Contract-Validated HTTP API):** Given `catalog-templates` protected by `@cilqe/auth`, unauthenticated/spoofed requests return `401`, `viewer` receives `403` on ingest/`PATCH`, `operator` receives `202` on ingest / `200` on `PATCH`, `GET /v1/ingestion-runs/{runId}` returns live progress, and `GET /v1/blank-templates/{id}/revisions` returns ordered revision history.
- **AC-10 (Dashboard Ingestion, Review & Revision Timeline UI):** Given `apps/dashboard` wired via Next.js BFF Route Handlers (`/api/catalog/*`), an `operator`/`admin` can select provider (`Gelato`), submit template IDs with `country`/`currency`, track live run status, inspect ingested templates (preview image, multi-market variant prices, print areas, revision history timeline), assign category/placement margins, and activate (`DRAFT`/`NEEDS_REVIEW` -> `ACTIVE`).
- **AC-11 (3-Mode Safety & Dual Persistence):** Given `PROVIDER_MODE=mock`, the full ingestion flow runs offline with `InMemory` or Postgres persistence; given `PROVIDER_MODE=sandbox`/`live` without `GELATO_API_KEY`, the adapter fails fast; `drizzle-kit` SQL migrations exist for `catalog.*` and pass an opt-in Postgres integration suite.
- **AC-12 (Full Monorepo Gate & E2E):** `pnpm verify` passes with exit code `0`, and Playwright smoke tests verify the Dashboard ingestion & template review flow.
- **AC-13 (Revision History, Breaking Demotion & Soft-Deactivation):** Re-ingesting identical data produces `outcome: "UNCHANGED"` with zero version bump; price/edit changes bump `version` and append a `BlankTemplateRevision` snapshot + `diffSummary`; shrinking a print area, changing `placeholderName`, or removing a variant soft-marks missing variants `'DISCONTINUED'`, flags `breakingPrintChange: true`, and auto-demotes `'ACTIVE'` -> `'NEEDS_REVIEW'`.
- **AC-14 (API Idempotency-Key Replay & Conflict):** Repeating `POST /v1/providers/gelato/ingest-templates` with identical `Idempotency-Key` + payload returns the original `IngestionRunDto` (`202`) without starting a duplicate workflow; reusing the key with a different payload returns `409 Conflict`.
- **AC-15 (Provider-Wide Namespace & Concurrent Overlap Serialization):** Overlapping syncs targeting `(gelato, templateId)` serialize and wait so the second run converges cleanly on the latest version without clobbering overrides, and all DB keys, S3 object keys, and event idempotency keys (`cilqe:{provider}:...`) remain strictly isolated by `provider`.

---

## 6. Beads Decomposition Checklist (Create Upon Spec Approval)

- [ ] Create Beads Epic linked to `specs/features/001-gelato-template-ingestion/spec.md` (`bd create --type epic --spec-id ...`)
- [ ] **Bead 1 (Contracts & Shared Primitives):** Update `contracts/` (`jsonschema`, `openapi`, `asyncapi`), `packages/temporal-contracts`, add `buildProviderIdempotencyKey` + canonical hash helper in `packages/domain-primitives`, and run `pnpm contracts:codegen`
- [ ] **Bead 2 (Domain & Persistence, blocked by Bead 1):** Refactor `BlankTemplate` aggregate (multi-market prices, variant `DISCONTINUED`, `NEEDS_REVIEW` demotion, `BlankTemplateRevision` snapshot/diff) + `ProviderTemplateAdapter` / `AssetMirrorPort` ports + Drizzle `catalog` schema/SQL migrations + InMemory/Drizzle repos
- [ ] **Bead 3 (Gelato ACL & Storage Adapter, blocked by Bead 2):** Implement `GelatoTemplateAdapter` (`mock` + live `fetch`), `GelatoTemplateMapper` (with category inference), `MinioAssetMirrorAdapter`, and sanitized Gelato fixtures
- [ ] **Bead 4 (HTTP & Temporal Activity Endpoints, blocked by Bead 2, 3, and Auth Spec 002 Bead 1):** Implement Fastify routes (`POST /v1/providers/{provider}/ingest-templates` with `Idempotency-Key` replay/`409`, `GET /v1/ingestion-runs/{runId}`, `GET/PATCH /v1/blank-templates/{id}`, `GET /v1/blank-templates/{id}/revisions` with `@cilqe/auth` RBAC) and `TASK_QUEUES.CATALOG_ACTIVITIES` worker bindings in `services/catalog-templates`
- [ ] **Bead 5 (Temporal Workflow, blocked by Bead 1, 4):** Implement `TemplateIngestionWorkflow` (split task queues, serialize-and-wait child sync, cross-template price deduplication) + determinism/activity tests in `services/workflows`
- [ ] **Bead 6 (Dashboard UI, blocked by Bead 1, 4, and Auth Spec 002 Bead 4):** Build BFF Route Handlers (`/api/catalog/*`) + Template Ingestion, Activation, and Revision History timeline UI in `apps/dashboard` + Playwright E2E test
- [ ] **Bead 7 (QA Verification, blocked by Bead 4, 5, 6):** Run `qa-verify` traceability against `AC-01`–`AC-15`, adversarial edge-case tests, and `pnpm verify`
