# Feature Spec 007: Cilqe Product Template Wizard & Automatic Print-Spec Extraction

- **Status:** Implemented
- **Owner:** Creative / Merchandising / Platform
- **Affected Bounded Contexts:** `catalog-templates`, `merchandising`, `creative-studio`, `dashboard`
- **Related ADRs:** [0008-cilqe-product-template-wizard-and-print-spec-parsing](../../architecture/0008-cilqe-product-template-wizard-and-print-spec-parsing.md), [0007-photoreal-blank-asset-packs-and-dual-ref-lifestyle](../../architecture/0007-photoreal-blank-asset-packs-and-dual-ref-lifestyle.md), [0006-template-less-creative-studio-and-retail-pricing](../../architecture/0006-template-less-creative-studio-and-retail-pricing.md)
- **Auth Dependency:** [002-dashboard-auth](../002-dashboard-auth/spec.md) (`@cilqe/auth` JWT identity & RBAC)
- **Beads Epic:** `cilqe-xfu` (`cilqe-xfu.1` – `cilqe-xfu.6`)

---

## 1. Problem & Goal

While Spec 003–006 built the underlying engines for live Gelato Catalog v3 sourcing (`services/catalog-templates`), photoreal studio blank calibration and `sharp` warping (`services/creative-studio`), and offers/bundles (`services/merchandising`), the operator UX remains fragmented across three separate routes (`/raw-products`, `/studio/blanks`, and `/offers/[id]`):

1. **Fragmented Product Definition:** An operator defining a sellable Cilqe product must hunt across supplier search cards, jump to a separate `/studio/blanks` workbench exposing raw mathematical parameters (`centerXSlope`, `drapeCurveFactor`, `wrinkleScalePx`), and re-assemble the product again inside an Offer.
2. **No Internal Cilqe Product Blueprint:** There is no single persisted, **market-agnostic** **Cilqe Product Template** holding curated supplier variants (`TemplateVariantSnapshot`), clean Cilqe storefront details/copy, a structured **Size Guide Table**, and calibrated photoreal **Print Zones**.
3. **Manual Print-Spec Transcription:** Operators receive supplier print-area specification files (e.g., Gelato PDF templates like `12 x 16 in` / `30.5 x 40.6 cm` Photoshop/Illustrator PDFs or PNG/JPEG guides) but cannot drop them into the studio for automatic dimension extraction and visual alignment overlay.

### Goal
1. **Replace Fragmented Navigation (`apps/dashboard`):**
   - Update the top navbar ([AppHeader.tsx](file:///home/samarrokhi/Projects/cilqe-automation/apps/dashboard/src/components/AppHeader.tsx)) to **`Overview` · `Product Templates` · `Artwork Library` · `Offers & Bundles`** (+ `Admin Users` for admins), replacing `Raw Products` and `Blank Assets`. Update Overview cards ([page.tsx](file:///home/samarrokhi/Projects/cilqe-automation/apps/dashboard/src/app/page.tsx)) to match.
   - Keep `/raw-products` and `/studio/blanks` reachable via direct URL with a subtle top banner pointing operators to `/product-templates` and `/product-templates/new`.
   - List both **`ACTIVE`** templates and resumable **`DRAFT`** templates on `/product-templates`, with 1-click **`Resume Wizard`**, **`Create Offer →`**, **`Add to Bundle`**, and **`+ New Product Template`** actions.
2. **5-Step Cilqe Product Template Wizard (`/product-templates/new` & `/product-templates/[id]`):**
   - Persistent top stepper, auto/manual **Save Draft** at any step (`1..5`), and a sticky right-hand **Live Product Card** preview:
     - **Step 1 — Supplier Product & Variants:** Dual-mode supplier picker (`catalog-templates` BFF) mapped 1:1 to a supplier family:
       - **`Browse Catalog` mode:** Full-catalog physical-blank discovery (`groupBy: 'physical_blank'`) partitioned by supplier catalog facets so every active blank (not just the first blank's print permutations) is discoverable and accurately counted (`isExactSummary: true`); quick category bar + full catalog selector; server-side keyword search and sorting (`Recommended`, `Brand A–Z`, `Most Colors`, `Most Variants`); server-side attribute filters (`ApparelManufacturer`, `GarmentCut`, `GarmentQuality`, `GarmentSubcategory`, `MugMaterial`, `PaperType`); print-technique segmented toggle (`DTG` | `Embroidery` | `All`) on apparel catalogs; compact uniform blank cards showing silhouette, brand/SKU, fit/quality badges, exact SKU count, size range, fabric/GSM, and real color swatch strip; numbered pagination (`Showing X–Y of N`, `Previous`, page buttons, `Next`, `12`/`24` per page); and a collapsed **Selected Supplier Product** summary bar once chosen.
       - **Post-Selection Print Configuration:** Selecting a physical blank loads its variants and `availablePrintConfigs`, presenting 3–4 common placement buttons (`Front Print`, `Front & Back`, `Back Print`) plus a compact `More placements (N)` dropdown (multi-zone DTG and embroidery) inside the curation panel rather than cluttering browse cards.
       - **`By Supplier Product ID` mode:** Exact Gelato `productUid` resolution (`POST /v1/providers/{provider}/products/resolve` -> `GET /v3/products/{productUid}`) that automatically selects the full sibling family (`All Family Variants`) with a 1-click toggle to restrict to `Only Matched Color`, manufacturer style SKU lookup via `ApparelManufacturerSKU` (e.g., `5000B`, `STTU200`), and smart inline guidance when a legacy Gelato Store Template UUID or `gelato.com` URL is pasted (ADR 0006).
       - **Variant Curation & Preview:** Market preview selector (`DE/EUR`, `US/USD`, `GB/GBP`) for live ephemeral base-cost inspection, color swatch chips + size pills with quick presets, automatic **textile bucket derivation** (`SOLID`, `HEATHER`, `GARMENT_DYED`, `PATTERNED`, `RIGID`), and auto-detected placement tabs (`Front` for `4-0`, `Front` + `Back` for `4-4`).
     - **Step 2 — Cilqe Product Details:** Storefront title, internal SKU slug, fit/cut, description, bullet highlights (pre-seeded from supplier fabric attributes), care instructions, and tags.
     - **Step 3 — Size Guide Table:** Editable measurement matrix whose columns sync automatically to Step 1's selected sizes (`cm` <-> `in` toggle with live conversion), category-seeded + dimension-seeded rows, **CSV / TSV paste parser**, optional measurement diagram upload, storefront preview toggle, and a non-blocking soft warning if left empty on apparel (`t-shirt`, `hoodie`).
     - **Step 4 — Blank Photos & Automatic Print-Zone Calibration:** Multi-placement tabs (`Front`, `Back`, optional `Left Sleeve` / `Right Sleeve` / `Neck`); guided asset checklist generated from Step 1's textile buckets; drag-and-drop **Print-Spec PDF/Image upload** (`POST /api/creative/print-specs/parse`) that automatically extracts physical print dimensions + placements and renders a semi-transparent alignment overlay over the uploaded studio blank photo; visual drag/resize print-zone box; live colorway swatch strip; and `sharp` geometry/ink parameters tucked inside a collapsed *"Advanced drape & ink"* drawer.
     - **Step 5 — Review & Create Cilqe Product Template:** Summary of curated variants, copy, size guide, calibrated blank readiness (`>= 1` calibrated photoreal blank photo required per declared placement to publish `ACTIVE`), and **Save Draft** / **Publish Template (`ACTIVE`)** / **Create Offer →** / **Add to Bundle**.
3. **Automatic Print-Spec Extraction (`services/creative-studio`):**
   - Add `POST /v1/print-specs/parse` (`multipart/form-data`), `GET /v1/print-specs/{id}`, and `GET /v1/print-specs/{id}/preview` backed by `creative.print_spec_documents` and content-addressed MinIO/S3 objects (`print-specs/${contentHash}.*`).
4. **Market-Agnostic `CilqeProductTemplate` Lifecycle & Offer/Bundle Stamping (`services/merchandising`):**
   - Add `CilqeProductTemplate` CRUD + `POST /v1/product-templates/{id}/create-offer` + `POST /v1/product-templates/{id}/add-to-bundle` backed by `merchandising.product_templates` and nullable `product_template_id` on `merchandising.product_offers` and `merchandising.product_bundle_items`. Existing Offers/Bundles remain frozen snapshots (`INV-CREATIVE-01`), while new mockup renders read the latest calibrated `StudioBlankBase` from `creative-studio`.

### Explicit Non-Goals
- Driving or scraping the external Gelato Dashboard UI (`dashboard.gelato.com`) or re-introducing Gelato Ecommerce Templates (`ADR 0006`).
- External paid OCR / cloud PDF parsing APIs (parsing must run locally and deterministically in all `PROVIDER_MODE` settings).
- Merging multiple distinct supplier families into a single template (1 supplier family per template; multi-placement tabs inside that family).
- Stage 3 Shopify Admin GraphQL publishing, Slack interactive HITL queues, or Gelato Orders v4 checkout submission.

---

## 2. Ubiquitous Language & Domain Rules

All terms follow [glossary.md](../../domain/glossary.md) and invariants in [invariants.md](../../domain/invariants.md).

- **`CilqeProductTemplateStatus`:** `'DRAFT' | 'ACTIVE' | 'ARCHIVED'`
- **`SizeGuideUnit`:** `'cm' | 'in'`
- **`PrintSpecParseConfidence`:** `'HIGH' | 'MEDIUM' | 'LOW'`
- **`TemplateVariantSnapshot`:** `{ externalProductUid, title, options, colorHex, weightGrams, dimensions, supportedCountries, notSupportedCountries }` (market-agnostic; no `unitCostCents` / `currency` / `priceFetchedAt`)
- **`CilqeProductTemplate`:** Internal provider-agnostic, market-agnostic blueprint owned by `services/merchandising`.
- **`ProductSizeGuide`:** `{ unit: SizeGuideUnit, columns: string[], rows: ProductSizeGuideRowDto[], diagramDataUrl?: string | null, notes?: string | null }`
- **`ProductTemplatePrintZone`:** `{ placement: PrintPlacement, view: string, widthInches: number, heightInches: number, minDpi: number, printSpecId?: string | null, printSpecPreviewUrl?: string | null, studioBlankBaseIds: string[] }`
- **`PrintSpecDocument`:** Content-addressed parsed print-area guide owned by `services/creative-studio`.

### Domain Rules & Invariants
1. **Draft Leniency vs. Active Publish Validation:**
   - A `CilqeProductTemplate` in `'DRAFT'` status MAY be saved or updated after any step (`wizardStep`: `1..5`) with partial details, empty size guide rows, or incomplete blank photos.
   - Transitioning `status` to `'ACTIVE'` (via `POST` or `PATCH`) MUST enforce:
     - Non-empty `title` (`>= 2` chars) and valid `provider` + `catalogUid` + `externalFamilyKey`;
     - `variants.length >= 1` (`TemplateVariantSnapshotDto`);
     - `printZones.length >= 1` where every declared zone satisfies `minDpi >= 300`, `widthInches > 0`, `heightInches > 0` (`INV-PRINT-01`), **AND** `studioBlankBaseIds.length >= 1` (requiring at least one calibrated photoreal `StudioBlankBase` per declared placement; SVG fallback alone blocks publish).
   - Invalid publish attempts fail deterministically with `422 TEMPLATE_INCOMPLETE` listing missing fields or uncalibrated placements.
2. **Automatic Print-Spec Extraction (`POST /v1/print-specs/parse`):**
   - Accepts `.pdf`, `.png`, `.jpg`, `.jpeg`, `.webp` (`<= 25 MB`). Corrupt, encrypted, empty, or unsupported files return `422 INVALID_PRINT_SPEC`.
   - **PDF Parsing:** Extracts `/TrimBox`, `/ArtBox`, `/CropBox`, or `/MediaBox` (`widthInches = widthPt / 72`, `heightInches = heightPt / 72`, e.g., `864 x 1152 pt` -> `12.0 x 16.0 in` / `30.48 x 40.64 cm` / `3600 x 4800 px @ 300 DPI`). Scans decoded PDF text/XMP streams for placement tokens (`front` -> `'default'`, `back` -> `'back'`, `left sleeve` -> `'sleeve_left'`, `right sleeve` -> `'sleeve_right'`) and explicit dimension patterns (`W x H in` / `W x H cm` / `W x H mm`). When explicit printable area text dimensions are present inside the PDF, they take precedence over raw page MediaBox dimensions; otherwise page box dimensions yield `MEDIUM` confidence (`LOW` only if fallback heuristic was needed).
   - **Image Parsing:** Uses `sharp` metadata to extract pixel dimensions and embedded `density` (DPI). Derives `widthInches = widthPx / dpi` and `heightInches = heightPx / dpi` (defaulting `dpi = 300` with `MEDIUM` confidence if EXIF/PNG pHYs omits DPI).
   - **Preview Rendering:** Generates a normalized preview PNG (`previewKey` under `print-specs/${contentHash}/preview.png`) using `pdftoppm` (`poppler-utils`) for PDFs (with a deterministic canvas/SVG fallback if `pdftoppm` is unavailable) or `sharp` resize (`<= 1400 px`) for images.
3. **Structured Size Guide Rules & Unit Conversion:**
   - Size guide `columns` sync to the distinct sorted size labels of Step 1's selected `variants` (`XS`, `S`, `M`, `L`, `XL`, ...), and opportunistically pre-seed matching numeric measurement rows when present in `variant.dimensions`.
   - Switching `unit` (`'cm' <-> 'in'`) converts numeric values deterministically using `1 in = 2.54 cm` (rounded to 1 decimal place for `cm` and 2 decimal places for `in`).
   - CSV/TSV paste normalizes header rows and measurement rows without losing non-numeric qualifiers. Leaving the Size Guide empty on apparel triggers a soft UI warning on Step 3 & Step 5, not a hard `ACTIVE` publish blocker.
4. **Textile Bucket & Multi-Placement Tab Derivation:**
   - Selected Step 1 colors derive distinct `(textilePattern, missingExactPhotoColorSlugs[])` requirements via Spec 006's `inferTextilePattern` rules (`SOLID`, `HEATHER`, `GARMENT_DYED`, `PATTERNED`, `RIGID`), driving Step 4's asset checklist so operators only upload photos needed for the curated swatches.
   - Step 4 seeds default placement tabs from the supplier family's print attributes (`Front` for `4-0` or default; `Front` + `Back` when `4-4` or back placement is present), and lets operators add optional `Left Sleeve`, `Right Sleeve`, or `Neck` tabs.
5. **1-Click Offer & Bundle Stamping (`create-offer` & `add-to-bundle`):**
   - Requires template `status === 'ACTIVE'` (rejects `DRAFT` or `ARCHIVED` with `409 TEMPLATE_NOT_ACTIVE`).
   - Accepts target `(country, currency)` and freshly live-quoted `variants: OfferVariantSnapshotDto[]` (plus optional `title`, `bundleId` / `newBundleTitle`, `label`, `quantity`).
   - Stamps a new `ProductOffer` (`DRAFT`) in `merchandising.product_offers` or inserts a new `ProductBundleItem` into `merchandising.product_bundle_items` (setting `productTemplateId = template.id`). Existing stamped Offers/Bundles stay frozen snapshots (`INV-CREATIVE-01`); subsequent mockup renders read the latest calibrated `StudioBlankBase` from `creative-studio`.
6. **RBAC Matrix (`INV-AUTH-01`):**
   - `viewer`: `GET /v1/product-templates`, `GET /v1/product-templates/{id}`, `GET /v1/print-specs/{id}`, `GET /v1/print-specs/{id}/preview`.
   - `operator`: All `viewer` actions + `POST /v1/print-specs/parse`, `POST /v1/product-templates`, `PATCH /v1/product-templates/{id}`, `POST /v1/product-templates/{id}/create-offer`, `POST /v1/product-templates/{id}/add-to-bundle`.
   - `admin`: All `operator` actions + `DELETE /v1/product-templates/{id}`.

---

## 3. Contract & Schema Changes

### 3.1 JSON Schema (`contracts/jsonschema/domain-primitives.json`) + `scripts/codegen.mjs`
- **Add Enums:**
  - `CilqeProductTemplateStatus`: `['DRAFT', 'ACTIVE', 'ARCHIVED']`
  - `SizeGuideUnit`: `['cm', 'in']`
  - `PrintSpecParseConfidence`: `['HIGH', 'MEDIUM', 'LOW']`
- **Add / Extend DTOs:**
  - `TemplateVariantSnapshotDto`: `{ externalProductUid, title, options, colorHex, weightGrams, dimensions, supportedCountries, notSupportedCountries }` (reused as base structure for `OfferVariantSnapshotDto` or parallel market-agnostic type)
  - `PrintSpecExtractedAreaDto`: `{ placement, label?, widthInches, heightInches, widthCm, heightCm, requiredWidthPx, requiredHeightPx, minDpi, confidence }`
  - `PrintSpecDocumentDto`: `{ id, contentHash, sourceFilename, sourceMimeType, pageCount, previewStorageKey, previewUrl, detectedAreas: PrintSpecExtractedAreaDto[], confidence: PrintSpecParseConfidence, parserNotes: string[], createdBy, createdAt }`
  - `ProductTemplateDetailsDto`: `{ description?, bulletHighlights?: string[], fitSummary?, careInstructions?: string[], tags?: string[], skuPrefix? }`
  - `ProductSizeGuideRowDto`: `{ label: string, values: Record<string, string> }`
  - `ProductSizeGuideDto`: `{ unit: SizeGuideUnit, columns: string[], rows: ProductSizeGuideRowDto[], diagramDataUrl?: string | null, notes?: string | null }`
  - `ProductTemplatePrintZoneDto`: `{ placement: PrintPlacement, view: string, widthInches: number, heightInches: number, minDpi: number, printSpecId?: string | null, printSpecPreviewUrl?: string | null, studioBlankBaseIds: string[] }`
  - `CilqeProductTemplateDto`: `{ id, title, slug?, status: CilqeProductTemplateStatus, wizardStep: number, provider: ProviderId, catalogUid, externalFamilyKey, familyName, brand?: string | null, printPlacementLabel?: string | null, fabricSummary?: string | null, familyAttributes: Record<string, string>, variantAxes: string[], variants: TemplateVariantSnapshotDto[], details: ProductTemplateDetailsDto, sizeGuide: ProductSizeGuideDto, printZones: ProductTemplatePrintZoneDto[], studioBlankBaseIds: string[], createdBy, createdAt, updatedAt }`
  - `PaginatedProductTemplatesResponseDto`, `CreateProductTemplateRequest`, `UpdateProductTemplateRequest`, `CreateOfferFromTemplateRequest` (`{ title?, country, currency, variants: OfferVariantSnapshotDto[] }`), `AddTemplateToBundleRequest` (`{ bundleId?, newBundleTitle?, label?, quantity?, country, currency, variants: OfferVariantSnapshotDto[] }`) (plus AJV validators in `scripts/codegen.mjs`).
  - `ResolveSupplierProductRequest` (`{ productUid, catalogUid? }`) and `ResolveSupplierProductResponseDto` (`{ matchedProductUid, catalogUid, fallbackSingleVariant, family: CatalogFamilyVariantsResponseDto }`) (plus `validateResolveSupplierProductRequest` AJV validator in `scripts/codegen.mjs`).
  - Extend `ProductOfferDto` and `ProductBundleItemDto` with optional `productTemplateId?: string | null`.

### 3.2 OpenAPI (`contracts/openapi/catalog-templates.yaml` v0.7.0, `contracts/openapi/creative-studio.yaml` v0.4.0 & `contracts/openapi/merchandising.yaml` v0.3.0)
- **`catalog-templates.yaml` v0.7.0:**
  - `POST /v1/providers/{provider}/products/resolve` (`viewer`+, `ResolveSupplierProductRequest` -> `200 ResolveSupplierProductResponseDto` / `400` / `404` / `503`).
- **`creative-studio.yaml` v0.4.0:**
  - `POST /v1/print-specs/parse` (`operator`+, `multipart/form-data` with `file`, optional `category`, optional `placement`, `Idempotency-Key` header -> `201 PrintSpecDocumentDto` / `200` replay / `409` conflict / `422 INVALID_PRINT_SPEC`).
  - `GET /v1/print-specs/{id}` (`viewer`+ -> `200 PrintSpecDocumentDto` / `404`).
  - `GET /v1/print-specs/{id}/preview` (`viewer`+ -> `200` `image/png` binary).
- **`merchandising.yaml` v0.3.0:**
  - `GET /v1/product-templates` (`viewer`+, optional `?status=`, `?q=`, `?limit=`, `?offset=`).
  - `POST /v1/product-templates` (`operator`+, `CreateProductTemplateRequest`, optional `Idempotency-Key` -> `201 CilqeProductTemplateDto` / `200` replay).
  - `GET /v1/product-templates/{id}` (`viewer`+ -> `200 CilqeProductTemplateDto` / `404`).
  - `PATCH /v1/product-templates/{id}` (`operator`+, `UpdateProductTemplateRequest` -> `200 CilqeProductTemplateDto` / `422 TEMPLATE_INCOMPLETE`).
  - `DELETE /v1/product-templates/{id}` (`admin` -> `204`).
  - `POST /v1/product-templates/{id}/create-offer` (`operator`+, `CreateOfferFromTemplateRequest` -> `201 ProductOfferDto` / `409 TEMPLATE_NOT_ACTIVE`).
  - `POST /v1/product-templates/{id}/add-to-bundle` (`operator`+, `AddTemplateToBundleRequest` -> `201 ProductBundleDto` / `409 TEMPLATE_NOT_ACTIVE`).

### 3.3 AsyncAPI (`contracts/asyncapi/events.yaml`)
- **Add:** `merchandising.product-template.published` (`CilqeProductTemplatePublished` carrying `templateId`, `title`, `provider`, `catalogUid`, `externalFamilyKey`, `variantCount`, `printZoneCount`, `occurredAt`).

### 3.4 Database Migrations
- **`services/creative-studio/drizzle/0002_print_spec_documents.sql`:**
  - Create `creative.print_spec_documents` (`id` PK, `content_hash` NOT NULL, `source_filename` NOT NULL, `source_mime_type` NOT NULL, `page_count` integer NOT NULL DEFAULT 1, `source_storage_key` NOT NULL, `preview_storage_key` NOT NULL, `detected_areas` jsonb NOT NULL, `confidence` text NOT NULL, `parser_notes` jsonb NOT NULL, `idempotency_key` text unique, `request_hash` text, `created_by` text NOT NULL, `created_at` timestamptz).
- **`services/merchandising/drizzle/0002_cilqe_product_templates.sql`:**
  - Create `merchandising.product_templates` (`id` PK, `title` NOT NULL, `slug` text, `status` text NOT NULL DEFAULT `'DRAFT'`, `wizard_step` integer NOT NULL DEFAULT 1, `provider` text NOT NULL, `catalog_uid` text NOT NULL, `external_family_key` text NOT NULL, `family_name` text NOT NULL, `brand` text, `print_placement_label` text, `fabric_summary` text, `family_attributes` jsonb NOT NULL, `variant_axes` jsonb NOT NULL, `variants` jsonb NOT NULL, `details` jsonb NOT NULL, `size_guide` jsonb NOT NULL, `print_zones` jsonb NOT NULL, `studio_blank_base_ids` jsonb NOT NULL, `idempotency_key` text unique, `request_hash` text, `created_by` text NOT NULL, `created_at` timestamptz, `updated_at` timestamptz).
  - Alter `merchandising.product_offers`: `ADD COLUMN IF NOT EXISTS "product_template_id" text`.
  - Alter `merchandising.product_bundle_items`: `ADD COLUMN IF NOT EXISTS "product_template_id" text`.

---

## 4. Edge Cases, Failure Modes & Provider Safety

1. **Idempotency (`INV-SAFE-02`):**
   - `POST /v1/print-specs/parse` and `POST /v1/product-templates` enforce `Idempotency-Key` + SHA-256 `request_hash`: matching replay returns `200` with existing entity; mismatched payload returns `409 IDEMPOTENCY_KEY_CONFLICT`.
   - `PrintSpecDocument` source and preview objects use content-addressed immutable MinIO/S3 keys (`print-specs/${contentHash}/...`, `putObjectIfAbsent`).
2. **Corrupt, Encrypted, or Unsupported Print-Spec Files:**
   - Encrypted PDFs (`/Encrypt`), zero-page PDFs without valid boxes, or truncated binary files return `422 INVALID_PRINT_SPEC` with clear operator remediation copy ("Upload an unencrypted vector/Photoshop PDF or PNG/JPEG/WebP guide, or enter print area dimensions manually").
3. **Missing `pdftoppm` Binary Fallback:**
   - In unit tests or minimal hosts without `poppler-utils`, PDF dimension/placement parsing still succeeds deterministically via native PDF box/stream inspection and renders an annotated placeholder overlay PNG (`widthPx × heightPx` proportional to `MediaBox`) rather than crashing. Production Docker (`services/creative-studio/Dockerfile`) installs `poppler-utils` so PDF guides render crisp visual overlays.
4. **Large File Uploads via Next.js BFF:**
   - Print-spec PDF/image uploads (`<= 25 MB`) route through `/api/creative/print-specs/parse`, already permitted under `apps/dashboard` `proxyClientMaxBodySize: '30mb'` and `/api/*` middleware pass-through.
5. **Wizard Draft Resumption & Multi-Market Stamping:**
   - Draft saves track `wizardStep` (`1..5`); leaving `/product-templates/new` or `/product-templates/[id]` mid-flow and clicking `Resume Wizard` restores the exact saved step, curated variants, copy, size guide table, and linked `studioBlankBaseIds` / `printSpecId`s.
   - Stamping an Offer or Bundle Item prompts/selects `(country, currency)`, fetches fresh live prices for `template.variants` from `/api/catalog/.../variant-prices`, and posts the quoted `OfferVariantSnapshotDto[]` to `create-offer` or `add-to-bundle`.
6. **`PROVIDER_MODE=mock` Determinism (`INV-SAFE-01`):**
   - All PDF/image parsing runs strictly in-process with zero outbound API calls; supplier lookups in Wizard Step 1 use `catalog-templates` configured via `CATALOG_PROVIDER_MODE`.
7. **Single-Product UID Resolution & Legacy Template UUID Guardrails:**
   - Resolving a `productUid` via `POST /v1/providers/{provider}/products/resolve` fetches the single SKU from Gelato (`GET /v3/products/{productUid}`), infers its catalog and family attributes, and expands to its full active sibling family (`fallbackSingleVariant: false`). If sibling catalog search cannot locate the family (e.g., unindexed or custom catalog), it cleanly falls back to a 1-variant family wrapper around the resolved SKU (`fallbackSingleVariant: true`).
   - Pasting a legacy Gelato Store Template UUID or `gelato.com` URL in Step 1 triggers an inline ADR 0006 guidance callout instead of sending an invalid `productUid` lookup.
   - Gelato `GarmentPrint` embroidery and short-sleeve codes (`chstc_emb`, `chstl_emb`, `chstr_emb`, `chstlg_emb`, `shslr`, `shsll`, `bk`) normalize to human-readable labels and placement mappings inside `GelatoCatalogMapper`.

---

## 5. Acceptance Criteria (Given / When / Then)

- **AC-01 (Contracts & Codegen Sync):** `contracts/jsonschema/domain-primitives.json`, `contracts/openapi/creative-studio.yaml` v0.4.0, `contracts/openapi/merchandising.yaml` v0.3.0, and `contracts/asyncapi/events.yaml` lint cleanly; `pnpm contracts:lint` and `pnpm contracts:check` pass with zero drift.
- **AC-02 (Automatic PDF Print-Spec Extraction):** Given an authenticated `operator` uploading an unencrypted PDF print guide whose `/MediaBox` is `[0 0 864 1152]` (`12 x 16 in` / `30.5 x 40.6 cm`) with `Front` / `Back` markers, `POST /v1/print-specs/parse` stores the PDF + preview PNG in MinIO/S3 and returns `201 PrintSpecDocumentDto` with `widthInches: 12`, `heightInches: 16`, `requiredWidthPx: 3600`, `requiredHeightPx: 4800`, and `minDpi: 300` (with idempotent `200` replay / `409` conflict on `Idempotency-Key`).
- **AC-03 (Automatic Image Print-Spec Extraction & Error Handling):** Uploading a `3600×4800` `300 DPI` PNG/JPEG print guide returns `201 PrintSpecDocumentDto` with `widthInches: 12`, `heightInches: 16`; uploading a corrupt or encrypted file returns `422 INVALID_PRINT_SPEC`.
- **AC-04 (`CilqeProductTemplate` Market-Agnostic Draft Save & Resume):** Given an `operator`, `POST /v1/product-templates` saves a `DRAFT` template with partial steps (`TemplateVariantSnapshot`s without locked market costs) and returns `201`; `PATCH /v1/product-templates/{id}` persists incremental step updates (`details`, `sizeGuide`, `printZones`, `studioBlankBaseIds`, `wizardStep`).
- **AC-05 (Active Publish Gate Requiring Calibrated Photoreal Blanks & Event):** Transitioning a template to `status: 'ACTIVE'` without `variants`, without a valid `>= 300 DPI` `printZones[]`, or when any declared `printZone` lacks a calibrated photoreal blank (`studioBlankBaseIds.length === 0`) fails with `422 TEMPLATE_INCOMPLETE`; valid templates transition to `ACTIVE` and emit `merchandising.product-template.published`.
- **AC-06 (1-Click Offer & Bundle Stamping Across Markets):** Calling `POST /v1/product-templates/{id}/create-offer` or `POST /v1/product-templates/{id}/add-to-bundle` on an `ACTIVE` template with target `(country, currency)` and freshly quoted `OfferVariantSnapshot[]` creates a `ProductOffer` (`201`) or updates/creates a `ProductBundle` (`201`) with `productTemplateId = id`; calling either on a `DRAFT` or `ARCHIVED` template fails with `409 TEMPLATE_NOT_ACTIVE`.
- **AC-07 (Replaced Global Navigation & Product Templates Library):** Top navbar ([AppHeader.tsx](file:///home/samarrokhi/Projects/cilqe-automation/apps/dashboard/src/components/AppHeader.tsx)) shows **`Overview`**, **`Product Templates`** (`/product-templates`), **`Artwork Library`** (`/studio`), and **`Offers & Bundles`** (`/offers`) (+ `Admin Users` for admins); `/product-templates` lists both `DRAFT` (with `Resume Wizard`) and `ACTIVE` (with `Create Offer →` / `Add to Bundle`) templates plus `+ New Product Template`, while `/raw-products` and `/studio/blanks` remain reachable via direct URL with a subtle banner pointing to the Wizard.
- **AC-08 (Wizard Step 1 & Step 2 — Supplier Selection & Details):** Step 1 embeds dual-mode supplier selection (`Browse Catalog` with server-side facet filters, DTG/Embroidery/All print-technique filtering, and deduplicated physical-blank cards with selectable print-placement pills; plus `By Supplier Product ID` lookup) + colorway/size pills + live ephemeral market cost preview, and displays auto-detected textile buckets (`SOLID`, `HEATHER`, `PATTERNED`) + seeded placement tabs; Step 2 pre-fills Cilqe title, SKU slug, description, bullet highlights, and care chips from supplier attributes.
- **AC-13 (Select by Supplier Product ID & Auto-Family Resolution):** Given an authenticated operator pasting a Gelato `productUid` into Step 1's `By Supplier Product ID` mode, `POST /v1/providers/{provider}/products/resolve` resolves the SKU and its sibling family, auto-selects all active family variants (`All Family Variants`) with a 1-click toggle to `Only Matched Color`, while pasting a Manufacturer SKU queries `ApparelManufacturerSKU` and pasting a legacy Template UUID displays non-blocking ADR 0006 guidance.
- **AC-09 (Wizard Step 3 — Size Guide Table):** Step 3 syncs size columns from Step 1's selected sizes, supports live `cm` <-> `in` unit toggle conversion, supports multi-row CSV/TSV paste, previews the formatted table, and displays a non-blocking soft warning if left empty on apparel.
- **AC-10 (Wizard Step 4 & Step 5 — Visual Multi-Placement Print-Zone Studio & Creation):** Step 4 presents placement tabs (`Front`, `Back`, plus optional `Sleeve`/`Neck`), lists only the textile-bucket photo slots derived from Step 1, parses dropped print-spec PDF/images automatically to render a draggable opacity-adjustable alignment overlay + visual print-box resize handles (with advanced `sharp` math collapsed in an optional drawer) + live colorway swatch strip; Step 5 enforces photoreal blank calibration per placement, publishes `ACTIVE`, and triggers `Create Offer →` or `Add to Bundle` with live market pricing.
- **AC-11 (RBAC & Clean Architecture Enforcement):** `viewer` receives `403` on print-spec parse and template create/patch/delete/create-offer/add-to-bundle; `operator` receives `403` on `DELETE /v1/product-templates/{id}` (`admin` succeeds); `pnpm arch:check` passes with all PDF/`sharp`/Poppler parsing confined to `services/creative-studio/src/infrastructure/adapters/`.
- **AC-12 (Full Verification & E2E):** Playwright E2E covering navigating to `Product Templates`, stepping through the 5-step wizard (including draft resume, size guide table, calibrated blank photo + automatic print-spec PDF/image extraction, and stamping an Offer from the template) passes in `PROVIDER_MODE=mock`, and `pnpm verify` exits `0`.

---

## 6. Beads Decomposition Checklist

- [x] Spec approved and linked to Beads Epic (`cilqe-xfu` — `specs/features/007-cilqe-product-template-wizard/spec.md`)
- [x] Bead 1 (`cilqe-xfu.1`, `007-B1`, Contracts & Codegen): Update `contracts/jsonschema/`, `contracts/openapi/creative-studio.yaml`, `contracts/openapi/merchandising.yaml`, `contracts/asyncapi/events.yaml`, and `scripts/codegen.mjs`, and regenerate `@cilqe/generated-types`
- [x] Bead 2 (`cilqe-xfu.2`, `007-B2`, `creative-studio` Print-Spec Parser & API): Add `creative.print_spec_documents` migration, automatic PDF/image print-spec extractor (`poppler-utils` + `sharp` in ACL), MinIO preview persistence, and `/v1/print-specs/*` endpoints (blocked by `cilqe-xfu.1`)
- [x] Bead 3 (`cilqe-xfu.3`, `007-B3`, `merchandising` `CilqeProductTemplate` Domain & API): Add `merchandising.product_templates` & `product_template_id` (`product_offers`, `product_bundle_items`) migration, market-agnostic `TemplateVariantSnapshot`, active photoreal publish gate, CRUD + `create-offer` / `add-to-bundle` endpoints (blocked by `cilqe-xfu.1`)
- [x] Bead 4 (`cilqe-xfu.4`, `007-B4`, `apps/dashboard` Nav Replacement & Library): Replace top-nav items with `Overview · Product Templates · Artwork Library · Offers & Bundles`, add Wizard banner on `/raw-products` & `/studio/blanks`, build `/product-templates` list (`DRAFT` resume + `ACTIVE` `Create Offer →` / `Add to Bundle`), and surface `productTemplateId` badge on Offers/Bundles (blocked by `cilqe-xfu.2`, `cilqe-xfu.3`)
- [x] Bead 5 (`cilqe-xfu.5`, `007-B5`, `apps/dashboard` 5-Step Product Template Wizard & E2E): Implement `/product-templates/new` & `/product-templates/[id]` 5-step wizard (Step 1 Supplier/Variants, Step 2 Copy, Step 3 Size Guide `cm`/`in` + CSV paste, Step 4 Multi-Placement Visual Print-Zone Studio + Auto PDF Overlay + Live Swatches, Step 5 Review/Publish/Stamp) + Playwright E2E (blocked by `cilqe-xfu.4`)
- [x] Bead 6 (`cilqe-xfu.6`, `007-B6`, QA & Verification): Run `qa-verify` (`AC-01..AC-12` traceability, `pnpm verify`, Playwright E2E, and Docker Compose rebuild smoke test) (blocked by `cilqe-xfu.5`)
