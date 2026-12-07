# ADR 0008: Cilqe Product Template Wizard & Automatic Print-Spec Extraction

- **Status:** Accepted
- **Date:** 2026-12-04
- **Related Spec:** [007-cilqe-product-template-wizard](../features/007-cilqe-product-template-wizard/spec.md)

## Context

Spec 003–006 introduced live supplier catalog sourcing (`catalog-templates` / `/raw-products`), calibrated photoreal studio blanks (`creative-studio` / `/studio/blanks`), and merchandising offers/bundles (`merchandising` / `/offers`). However, defining a single sellable Cilqe product currently forces operators across three disconnected UI pages (`/raw-products` -> `/studio/blanks` -> `/offers/[id]`) with raw mathematical calibration controls (`centerXSlope`, `drapeCurveFactor`, `wrinkleScalePx`) exposed directly and no structured home for Cilqe-owned product copy, size guide measurement tables, or uploaded supplier print-area specification documents (PDF/image guides from Gelato).

We need a single, guided **Cilqe Product Template Wizard** (`Supplier Product -> Product Details -> Size Guide -> Blank Photos & Print Zones -> Create Cilqe Product Template`) that preserves Clean Architecture bounded-context isolation, supports draft resumption at any step, keeps templates market-agnostic across regions, and automatically extracts physical dimensions and overlay previews from uploaded supplier PDF/image print guides.

## Decision

1. **Market-Agnostic `CilqeProductTemplate` Aggregate in `services/merchandising` (`merchandising.product_templates`):**
   - `CilqeProductTemplate` lives inside the `merchandising` bounded context (`services/merchandising`) as a persisted, provider-agnostic, **market-agnostic** product blueprint (`DRAFT` | `ACTIVE` | `ARCHIVED`) mapped 1:1 to a single supplier family (`provider`, `catalogUid`, `externalFamilyKey`).
   - Instead of locking a target `(country, currency)` or stale `unitCostCents` on the template, it persists market-agnostic `TemplateVariantSnapshot` entries (`externalProductUid`, `title`, `options`, `colorHex`, `weightGrams`, `dimensions`, `supportedCountries`, `notSupportedCountries`), while Wizard Step 1 offers live ephemeral cost previews (`DE/EUR`, `US/USD`, `GB/GBP`) via `catalog-templates`.
   - Cross-context references to `services/creative-studio` (`PrintSpecDocument` IDs, `StudioBlankBase` IDs) are stored strictly by value (IDs + derived metadata), with zero cross-service database foreign keys or TypeScript imports.
   - Supports incremental wizard auto-save / `DRAFT` resumption from `/product-templates`, requires at least one calibrated photoreal `StudioBlankBase` (`studioBlankBaseIds.length >= 1`) per declared `printZone` before transitioning to `ACTIVE`, and supports 1-click stamping into **both** Offers (`POST /v1/product-templates/{id}/create-offer`) and Bundle Items (`POST /v1/product-templates/{id}/add-to-bundle`) by fetching fresh market costs (`OfferVariantSnapshot`) at stamp time (`product_template_id` persisted on `merchandising.product_offers` and `merchandising.product_bundle_items`). Existing stamped Offers/Bundles stay frozen snapshots per `INV-CREATIVE-01`, while subsequent mockup renders automatically pick up updated blank calibrations from `creative-studio`.

2. **Automatic Print-Spec Parsing in `services/creative-studio` (`POST /v1/print-specs/parse`):**
   - `creative-studio` owns `PrintSpecDocument` parsing, normalization, and content-addressed MinIO/S3 persistence (`print-specs/${contentHash}.*`).
   - **PDF Parsing:** Deterministically inspects `/TrimBox`, `/ArtBox`, `/CropBox`, and `/MediaBox` (`72 pt = 1 in`; e.g., an `864 x 1152 pt` Gelato print-spec PDF yields `12 x 16 in` / `30.48 x 40.64 cm` / `3600 x 4800 px @ 300 DPI`) and scans PDF content/XMP streams for placement hints (`front`, `back`, `sleeve_left`, `sleeve_right`) and explicit `W x H` dimension labels (`in` / `cm`).
   - **Image Parsing:** Uses `sharp` inside `infrastructure/adapters/` to read pixel width/height and embedded DPI (`density`), deriving physical inches (`widthPx / dpi`, defaulting to `300 DPI` when metadata omits density).
   - **Alignment Overlay Preview:** Renders page 1 of an uploaded PDF to a normalized PNG via `poppler-utils` (`pdftoppm`) inside `node:24-bookworm-slim` (with a deterministic vector/placeholder PNG fallback when `pdftoppm` is absent in lightweight test/CI environments).

3. **Unified Wizard UX Replacing Fragmented Navigation (`apps/dashboard`):**
   - Top navigation (`AppHeader.tsx`) becomes **`Overview · Product Templates · Artwork Library · Offers & Bundles`** (plus `Admin Users` for admins), replacing `Raw Products` and `Blank Assets`. The Overview landing page updates accordingly.
   - Legacy routes (`/raw-products`, `/studio/blanks`) remain mounted and functional via direct URL with a subtle top banner pointing operators to the new Wizard (`/product-templates` / `/product-templates/new`).
   - Inside `/product-templates/new` (and `/product-templates/[id]`): Step 1 embeds supplier catalog search + curated variant selection; Step 2 captures Cilqe storefront copy; Step 3 provides an interactive `cm`/`in` + CSV-pasteable Size Guide editor (opportunistically pre-seeded from numeric `variant.dimensions` when available, with a soft warning rather than hard block if empty on apparel); Step 4 auto-seeds placement tabs from supplier print type (`Front` for `4-0`, `Front + Back` for `4-4`, plus optional `Left Sleeve` / `Right Sleeve` / `Neck`) with visual direct-manipulation Blank Photo + PDF Print-Zone Overlay calibration and collapsed *"Advanced drape & ink"* math.

## Alternatives Considered

- **Option A — Lock templates to one `(country, currency)` with cached base costs:** Rejected because the same Cilqe blank + copy + size guide + print calibration sells across `DE/EUR`, `US/USD`, and `GB/GBP`; locking costs on the template creates market duplication and stale cost drift.
- **Option B — Store `CilqeProductTemplate` inside `services/catalog-templates`:** Rejected because `catalog-templates` is intentionally stateless/ephemeral for live supplier catalog proxies (ADR 0004/0006), whereas product blueprints, curated variants, copy, and offer/bundle stamping belong in `merchandising`.
- **Option C — Rely solely on an external LLM/OCR API for PDF dimension extraction:** Rejected due to non-determinism, external network cost/latency, and violation of `PROVIDER_MODE=mock` offline determinism; deterministic PDF box + stream parsing works instantaneously and deterministically in all modes.

## Consequences & Guardrails

- **Easier:** Operators define a complete reusable, multi-market Cilqe product in one resumable 5-step flow and launch Offers or Bundle items in one click; Gelato PDF print guides automatically populate physical print dimensions and visual alignment overlays.
- **Harder / Trade-offs:** `services/creative-studio/Dockerfile` adds `poppler-utils` (`pdftoppm`) to the runtime image for crisp PDF-to-PNG preview rendering; fallback rendering ensures tests without `poppler-utils` still pass deterministically.
- **Enforced Guardrails:**
  - `pnpm arch:check` and `tests/architecture/architecture.test.ts` enforce that `pdf`/`sharp`/`poppler` parsing stays confined inside `services/creative-studio/src/infrastructure/adapters/`, with zero cross-service imports between `merchandising`, `creative-studio`, and `dashboard`.
  - `INV-PRINT-01` & active publish gates enforce `minDpi >= 300`, positive physical dimensions, and `studioBlankBaseIds.length >= 1` per print zone before a `CilqeProductTemplate` may transition to `ACTIVE`.
  - `INV-CREATIVE-01` preserves existing stamped `ProductOffer` / `ProductBundleItem` snapshots as immutable against template edits.
  - `INV-AUTH-01` enforces RBAC (`viewer` read, `operator` author/parse/create-offer/add-to-bundle, `admin` delete) on all new endpoints.
  - `INV-SAFE-02` enforces content-addressed `print-specs/${contentHash}.*` writes and `Idempotency-Key` support on `POST /v1/print-specs/parse` and `POST /v1/product-templates`.
