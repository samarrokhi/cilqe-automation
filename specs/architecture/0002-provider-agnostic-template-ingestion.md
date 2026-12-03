# ADR 0002: Provider-Agnostic Template Ingestion & Hybrid Gelato Flow

- **Status:** Superseded by [ADR 0006](./0006-template-less-creative-studio-and-retail-pricing.md)
- **Date:** 2026-12-01
- **Related Spec:** [001-gelato-template-ingestion](../features/001-gelato-template-ingestion/spec.md)

## Context

`cilqe-automation` needs to ingest blank POD templates from external providers starting with Gelato. Gelato exposes two complementary API surfaces:
1. **Ecommerce Templates API** (`GET /v1/templates/{templateId}`): returns template metadata, variant `productUid`s, temporary S3 `previewUrl`, and `imagePlaceholders` (`name`, `printArea`, `width`/`height` in mm), but **no manufacturing base cost**.
2. **Product Catalog / Prices API** (`GET /v3/products/{productUid}/prices`): returns per-country, per-currency unit pricing tiers, but no pre-configured store template placeholders.

Additionally, Gelato will be the first of multiple POD providers (e.g., Printful, Printify), vendor `previewUrl` S3 links expire, vendor updates can introduce breaking print changes, and Temporal orchestration must not break DDD bounded-context isolation.

## Decision

1. **Provider-Agnostic `BlankTemplate` Aggregate & `ProviderTemplateAdapter` Port:**
   - Replace Gelato-specific fields on `BlankTemplate` with `(provider, externalTemplateId, category, status, previewAsset, variants[])` where variants carry per-market `prices: MarketPrice[]` and soft-deactivation `status: 'ACTIVE' | 'DISCONTINUED'`.
   - Isolate all Gelato API concepts behind `GelatoTemplateAdapter` + `GelatoTemplateMapper` in `services/catalog-templates/src/infrastructure/adapters/gelato/`.
2. **Hybrid Gelato Ingestion + Category Inference:**
   - Ingest template structure + `imagePlaceholders` from `GET /v1/templates/{templateId}`, infer category with `'uncategorized'` fallback, deduplicate `productUid`s per `(country, currency)`, and fetch unit base costs (`quantity === 1`) from `GET /v3/products/{productUid}/prices`.
3. **Preview Image Mirroring (`AssetMirrorPort`):**
   - Mirror `previewUrl` bytes into MinIO/S3 keyed by content hash (`blanks/{provider}/{externalTemplateId}/{contentHash}.{ext}`).
4. **Split Temporal Task Queues:**
   - `services/workflows` runs workflow definitions (`cilqe-template-ingestion`) and proxies activity calls to `cilqe-catalog-activities` hosted by `services/catalog-templates/src/interfaces/temporal/`, sharing only `@cilqe/temporal-contracts` with zero cross-service imports.
5. **Versioned Revision Ledger & Breaking Change Auto-Demotion (`BlankTemplateRevision`):**
   - Persist monotonic `version` + canonical `contentHash` on `BlankTemplate`, skip version bumps on no-op re-ingestion (`UNCHANGED`), append immutable snapshots + structured diffs in `catalog.blank_template_revisions`, soft-deactivate missing variants as `'DISCONTINUED'`, and auto-demote `'ACTIVE'` -> `'NEEDS_REVIEW'` when `breakingPrintChange: true`.
6. **4-Layer Provider-Wide Idempotency (Serialize & Wait):**
   - Namespace all keys by `provider`: (1) `UNIQUE (provider, idempotency_key)` + `request_hash` (`202` replay / `409` mismatch), (2) intra-run `templateIds` & `(provider, externalProductUid, country, currency)` price deduplication, (3) deterministic child sync + `SELECT ... FOR UPDATE` serialization where overlapping runs wait and converge on the latest version, and (4) content-addressed S3 keys + `cilqe:{provider}:...` event keys.

## Alternatives Considered

- **Catalog-Only Ingestion (`/v3/catalogs` + manual print areas):** Rejected because Ecommerce Templates already encode exact print placements and variants.
- **Synchronous HTTP Ingestion or Co-locating Workflows inside `catalog-templates`:** Rejected due to timeout/rate-limit fragility and blurring orchestration vs. domain boundaries.
- **Hard-deleting missing variants or ignoring breaking print changes on `ACTIVE` templates:** Rejected because existing `ProductDraft`s and pipeline runs depend on historical variant references and verified print dimensions.

## Consequences & Guardrails

- `.dependency-cruiser.cjs` (`acl-isolation`, `domain-no-outer-layers`, `no-cross-service-imports`) ensures Gelato HTTP/SDK details, `@aws-sdk/client-s3`, and `catalog-templates` internals remain isolated.
- `drizzle-kit` SQL migrations manage `catalog.*` tables while an `InMemory` repository supports fast, zero-Docker `pnpm verify` runs.
- `PROVIDER_MODE=mock` exercises the full pipeline offline via sanitized Gelato fixtures in `services/catalog-templates/fixtures/`.
