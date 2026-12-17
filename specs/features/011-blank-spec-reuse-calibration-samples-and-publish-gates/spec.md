# Feature Spec 011: Cross-Blank Spec Reuse, Calibration Grid Samples & Risk-Tiered Publish Gates

- **Status:** Implemented
- **Owner:** Product / Creative / Merchandising / Platform
- **Depends On:** [010-missing-print-guide-provenance-and-visual-calibration](../010-missing-print-guide-provenance-and-visual-calibration/spec.md)
- **Affected Bounded Contexts:** `creative-studio`, `merchandising`, `dashboard`
- **Related ADRs:** [0012-missing-print-guide-triage-and-synthetic-visual-guides](../../architecture/0012-missing-print-guide-triage-and-synthetic-visual-guides.md), [0006-template-less-creative-studio-and-retail-pricing](../../architecture/0006-template-less-creative-studio-and-retail-pricing.md)
- **Auth Dependency:** [002-dashboard-auth](../002-dashboard-auth/spec.md) (`@cilqe/auth` JWT identity & RBAC)
- **Beads Epic:** `cilqe-4p6` (`cilqe-4p6.1` – `cilqe-4p6.6`)

---

## 1. Problem & Goal

[Feature Spec 010](../010-missing-print-guide-provenance-and-visual-calibration/spec.md) establishes print-spec provenance, risk tiers, defensive pre-flight margins, and visual photo calibration so unguided blanks render accurate mockups. However, three operational and fulfillment-safety gaps remain when suppliers do not provide printing guides:

1. **Duplicate Onboarding Work Across Equivalent Blanks:** In POD catalogs, the same physical blank (e.g., *Bella+Canvas 3001*, *Gildan 5000*, *Comfort Colors 1717*, *11oz ORCA Ceramic Mug*) appears across multiple catalog families (`ApparelManufacturer` + `ApparelManufacturerSKU`), regional sub-catalogs, or print-placement variants. Because `PrintSpecDocument` carries no blank-matching metadata, operators cannot discover or reuse a previously verified guide from a sibling blank.
2. **No Empirical Ground-Truth Measurement Workflow:** When a supplier omits a guide—or support provides vague answers—POD operators verify real-world print bounds, vertical collar drop, horizontal centering drift, and bleed cut with a single **Calibration Grid Sample Order**. Currently, the platform has no 300 DPI ruler/crosshair calibration test artwork generator and no structured ledger to record empirical sample measurements (`SampleVerificationRecord`).
3. **Unguarded Publishing of High-Risk Unverified Blanks:** Without a publishing gate (`INV-PRINT-03`), geometry-sensitive blanks (`TIER_2_GEOMETRY`: mugs, phone cases, pillows, embroidery) and structural blanks (`TIER_3_STRUCTURAL`: AOP cut-and-sew, hardcover photobooks, die-cut packaging) without a supplier guide or sample verification can advance into `READY_FOR_REVIEW` Offers/Bundles and live fulfillment, risking clipped designs, seam misalignment, and customer refunds.

### Goal
1. **Cross-Blank & Manufacturer-SKU Spec Reuse Library (`services/creative-studio`):**
   - Tag `PrintSpecDocument` with optional blank-matching metadata (`category`, `manufacturer`, `manufacturerSku`, `catalogUid`, `blankFamilyKey`) in `creative.print_spec_documents`.
   - Expose `GET /v1/print-specs/suggestions` returning ranked reusable print specs (`EXACT_MANUFACTURER_SKU` → `SAME_FAMILY` → `EQUIVALENT_CATEGORY_DIMENSIONS`), excluding unbranded Gelato sentinel values (`"none"`, `""`, `"n/a"`, `"-1"`).
2. **Deterministic 300 DPI Calibration Grid Generator (`services/creative-studio`):**
   - Expose `POST /v1/print-specs/calibration-grid` and `GET /v1/print-specs/calibration-grid/{contentHash}/image` to render and store a content-addressed 300 DPI ruler, crosshair, trim/bleed, and safe-zone test PNG (`SharpCalibrationGridAdapter` inside `infrastructure/adapters/imaging/`), ready to print on a single physical sample order.
3. **Physical Sample Verification Ledger (`services/merchandising`):**
   - Persist `SampleVerificationRecord` audit rows in `merchandising.template_sample_verifications` and expose `POST /v1/product-templates/{id}/zones/{placement}/verify-sample` and `GET /v1/product-templates/{id}/sample-verifications`.
   - Recording empirical measurements updates zone dimensions, upgrades `specProvenance` to `'SAMPLE_VERIFIED'`, and emits `merchandising.product-template.sample-verified`.
4. **Risk-Tiered Publishing Eligibility & Dashboard Workflows (`services/merchandising` & `apps/dashboard`):**
   - Compute deterministic `publishingEligibility` (`'LIVE_READY' | 'SAMPLE_ONLY' | 'BLOCKED'`) and `unverifiedPrintSpecWarnings[]` across `CilqeProductTemplate`, `ProductOffer`, and `ProductBundle`.
   - Enforce `422 UNVERIFIED_STRUCTURAL_PRINT_SPEC` on `TIER_3_STRUCTURAL` Offer/Bundle transitions to `READY_FOR_REVIEW` without `SUPPLIER_GUIDE` or `SAMPLE_VERIFIED`; cap unverified `TIER_2_GEOMETRY` items at `SAMPLE_ONLY` unless `admin` records an audited `AdminSpecOverride`.
   - Surface reuse suggestions, one-click **Download Calibration Grid**, **Log Sample Verification**, and **Copy Supplier Spec Inquiry** helpers in the Template Wizard and Offer/Bundle/HITL badges in `apps/dashboard`.

### Explicit Non-Goals
- Automated live placement of physical sample orders via Gelato Orders API v4 (Stage 3 order submission scope).
- Automated web scraping or external API polling of brand manufacturer spec sheets.
- Direct email/ticketing integration with supplier support desks (copy-ready inquiry template only).

---

## 2. Ubiquitous Language & Domain Rules

All terms follow [glossary.md](../../domain/glossary.md) and invariants in [invariants.md](../../domain/invariants.md) (`INV-PRINT-01`, `INV-PRINT-02`, `INV-PRINT-03`, `INV-CREATIVE-01`, `INV-SAFE-01`, `INV-SAFE-02`, `INV-AUTH-01`).

- **`PrintSpecMatchConfidence`:** `'EXACT_MANUFACTURER_SKU' | 'SAME_FAMILY' | 'EQUIVALENT_CATEGORY_DIMENSIONS'`
- **`PrintSpecSuggestion`:** `{ spec: PrintSpecDocumentDto; matchConfidence: PrintSpecMatchConfidence; matchReason: string }`
- **`CalibrationGridArtwork`:** `{ contentHash: string; storageKey: string; imageUrl: string; widthPx: number; heightPx: number; dpi: number; requireAlpha: boolean }`
- **`SampleVerificationRecord`:** `{ id: string; productTemplateId: string; placement: PrintPlacement; sampleOrderRef?: string | null; measuredWidthInches: number; measuredHeightInches: number; topOffsetInches?: number | null; horizontalDriftMm?: number | null; bleedObservedMm?: number | null; samplePhotoReferenceId?: string | null; notes?: string | null; verifiedBy: string; verifiedAt: string }`
- **`PublishingEligibility`:** `'LIVE_READY' | 'SAMPLE_ONLY' | 'BLOCKED'`
- **`AdminSpecOverride`:** `{ reason: string; approvedBy: string; approvedAt: string; riskTier: 'TIER_2_GEOMETRY' }`

### Domain Rules & Invariants

1. **Manufacturer Normalization & Sentinel Exclusion:**
   - Blank-matching queries MUST normalize `manufacturer` and `manufacturerSku` (trim, case-insensitive, collapse whitespace) and treat Gelato sentinel tokens (`"none"`, `"unknown"`, `"n/a"`, `"-1"`, `""`) as `null` so unbranded garments never false-match as `EXACT_MANUFACTURER_SKU`.
   - Suggestion ranking order is strictly:
     1. `EXACT_MANUFACTURER_SKU`: matching `(normalizedManufacturer, normalizedManufacturerSku)` and `category`.
     2. `SAME_FAMILY`: matching `blankFamilyKey` (or `catalogUid` + normalized family stem).
     3. `EQUIVALENT_CATEGORY_DIMENSIONS`: matching `category` and target placement dimensions within `±0.5 in`.

2. **Deterministic 300 DPI Calibration Grid Generation (`INV-PRINT-01`, `INV-CREATIVE-01`):**
   - `widthPx = Math.ceil(widthInches * minDpi)` and `heightPx = Math.ceil(heightInches * minDpi)` where `minDpi >= 300`.
   - Enforce a memory/DoS guardrail: reject dimensions exceeding `10000 px` on either axis or `64_000_000` total pixels with `422 CALIBRATION_GRID_TOO_LARGE`.
   - Render with transparent alpha background when `requireAlpha === true` (DTG apparel), or solid white + outer bleed ring when `requireAlpha === false` (mugs, posters, phone cases), drawing 1-inch / 10-mm ruler ticks, safe-zone inner rectangle, center crosshair, and `W×H in @ DPI` legend.
   - Store immutably in MinIO/S3 under `calibration-grids/${contentHash}.png` via `putObjectIfAbsent`.

3. **Sample Verification Upgrade & Stale-Claim Demotion (`INV-PRINT-01`, `INV-PRINT-03`):**
   - `POST /v1/product-templates/{id}/zones/{placement}/verify-sample` requires `measuredWidthInches > 0`, `measuredHeightInches > 0`, and non-empty `notes` or `sampleOrderRef`.
   - Recording verification appends an immutable `SampleVerificationRecord` to `merchandising.template_sample_verifications`, updates the target zone's `widthInches` and `heightInches` to the measured values, sets `specProvenance = 'SAMPLE_VERIFIED'`, attaches `latestSampleVerification`, and recomputes `publishingEligibility`.
   - **Stale-Verification Guard:** Any subsequent manual edit to a `SAMPLE_VERIFIED` zone's `widthInches` or `heightInches` (without a new sample verification or attached guide) MUST immediately demote `specProvenance` to `'MANUAL_ESTIMATE'` and re-evaluate `publishingEligibility`.

4. **Risk-Tiered Publishing Eligibility Matrix (`INV-PRINT-03`):**
   - Evaluated across every `ProductTemplatePrintZone` via shared `evaluatePublishingEligibility` in `@cilqe/domain-primitives/print-spec-policy`:
     - **`TIER_1_PLATEN`:** Eligible for `'LIVE_READY'` even when unverified; emits `unverifiedPrintSpecWarnings[]` whenever provenance is outside `['SUPPLIER_GUIDE', 'SAMPLE_VERIFIED']`.
     - **`TIER_2_GEOMETRY`:** `'LIVE_READY'` if provenance is in `['SUPPLIER_GUIDE', 'SAMPLE_VERIFIED', 'MANUFACTURER_SKU_INHERITED']` **or** an audited `AdminSpecOverride` exists; otherwise `'SAMPLE_ONLY'` (allows template `ACTIVE` and mockup/sample workflows, but surfaces `SAMPLE_ONLY` on Offers/Bundles and blocks live `DRY_RUN_PUBLISH=false` promotion).
     - **`TIER_3_STRUCTURAL`:** `'LIVE_READY'` strictly if provenance is in `['SUPPLIER_GUIDE', 'SAMPLE_VERIFIED']`; otherwise `'BLOCKED'` (rejects Offer/Bundle transition to `READY_FOR_REVIEW` with `422 UNVERIFIED_STRUCTURAL_PRINT_SPEC`).
   - **Cross-Context Snapshot Propagation:** When stamping a `ProductOffer` or `ProductBundleItem` from a `CilqeProductTemplate`, `services/merchandising` snapshots `publishingEligibility` and `unverifiedPrintSpecWarnings[]` onto the Offer/Bundle entity without any runtime dependency on `services/creative-studio`.

5. **RBAC & Idempotency (`INV-AUTH-01`, `INV-SAFE-02`):**
   - `viewer` can read `GET /v1/print-specs/suggestions` and `GET /v1/product-templates/{id}/sample-verifications`.
   - `operator` and `admin` can generate calibration grids (`POST /v1/print-specs/calibration-grid`), attach inherited specs, and record sample verifications (`POST /v1/product-templates/{id}/zones/{placement}/verify-sample` honoring `Idempotency-Key` + `request_hash`).
   - `admin` ONLY can record `POST /v1/product-templates/{id}/spec-override` (`operator` and `viewer` receive `403`); `AdminSpecOverride` is strictly limited to `TIER_2_GEOMETRY` and MUST NEVER override `TIER_3_STRUCTURAL` or `INV-PRINT-01` (300+ DPI).

---

## 3. Contract & Schema Changes

- **JSON Schema (`contracts/jsonschema/domain-primitives.json`) + `scripts/codegen.mjs`:**
  - Add enums:
    - `PrintSpecMatchConfidence`: `['EXACT_MANUFACTURER_SKU', 'SAME_FAMILY', 'EQUIVALENT_CATEGORY_DIMENSIONS']`
    - `PublishingEligibility`: `['LIVE_READY', 'SAMPLE_ONLY', 'BLOCKED']`
  - Add DTOs & Request/Response schemas (with AJV validators):
    - `PrintSpecSuggestionDto`, `PrintSpecSuggestionsResponseDto`
    - `GenerateCalibrationGridRequest`, `CalibrationGridResponseDto`
    - `SampleVerificationRecordDto`, `VerifyPrintZoneSampleRequest`, `SampleVerificationsListResponseDto`
    - `AdminSpecOverrideDto`, `AdminSpecOverrideRequest`
  - Extend `PrintSpecDocumentDto` with optional `category?: BlankCategory | null`, `manufacturer?: string | null`, `manufacturerSku?: string | null`, `catalogUid?: string | null`, `blankFamilyKey?: string | null`.
  - Extend `ProductTemplatePrintZoneDto` with optional `inheritedFromSpecId?: string | null`, `latestSampleVerification?: SampleVerificationRecordDto | null`.
  - Extend `CilqeProductTemplateDto`, `ProductOfferDto`, and `ProductBundleDto` with optional `publishingEligibility?: PublishingEligibility`, `unverifiedPrintSpecWarnings?: string[]`, `adminSpecOverride?: AdminSpecOverrideDto | null`.
- **OpenAPI:**
  - `contracts/openapi/creative-studio.yaml` (`0.7.0` → `0.8.0`):
    - Extend `POST /v1/print-specs/parse` optional multipart fields (`category`, `manufacturer`, `manufacturerSku`, `catalogUid`, `blankFamilyKey`).
    - Add `GET /v1/print-specs/suggestions` (`?category=&manufacturer=&manufacturerSku=&blankFamilyKey=&placement=&widthInches=&heightInches=`).
    - Add `POST /v1/print-specs/calibration-grid` and `GET /v1/print-specs/calibration-grid/{contentHash}/image`.
  - `contracts/openapi/merchandising.yaml` (`0.5.0` → `0.6.0`):
    - Add `POST /v1/product-templates/{id}/zones/{placement}/verify-sample` (`operator`+, `Idempotency-Key` -> `201` / `200` replay / `409` conflict).
    - Add `GET /v1/product-templates/{id}/sample-verifications` (`viewer`+).
    - Add `POST /v1/product-templates/{id}/spec-override` (`admin` only -> `200`).
- **AsyncAPI (`contracts/asyncapi/events.yaml`):**
  - Add `merchandising.product-template.sample-verified` (`ProductTemplateSampleVerified` carrying `productTemplateId`, `placement`, `sampleVerificationId`, `measuredWidthInches`, `measuredHeightInches`, `publishingEligibility`, `verifiedBy`, `occurredAt`).
- **Database Schema (Zero Cross-Schema FKs per `adl/data/database-topology.adl`):**
  - `services/creative-studio/drizzle/0005_print_spec_blank_matching.sql`:
    - Alter `creative.print_spec_documents`: add nullable `category` (`text`), `manufacturer` (`text`), `manufacturer_sku` (`text`), `catalog_uid` (`text`), `blank_family_key` (`text`), plus index `(category, manufacturer, manufacturer_sku)`.
  - `services/merchandising/drizzle/0003_template_sample_verifications.sql`:
    - Create `merchandising.template_sample_verifications`: `id` (`text` PK), `product_template_id` (`text` NOT NULL FK → `merchandising.product_templates(id)` ON DELETE CASCADE), `placement` (`text` NOT NULL), `sample_order_ref` (`text` nullable), `measured_width_inches` (`double precision` NOT NULL), `measured_height_inches` (`double precision` NOT NULL), `top_offset_inches` (`double precision` nullable), `horizontal_drift_mm` (`double precision` nullable), `bleed_observed_mm` (`double precision` nullable), `sample_photo_reference_id` (`text` nullable), `notes` (`text` nullable), `idempotency_key` (`text` nullable unique), `request_hash` (`text` nullable), `verified_by` (`text` NOT NULL), `verified_at` (`timestamptz` NOT NULL).

---

## 4. Edge Cases, Failure Modes & Provider Safety

1. **Unbranded `"none"` Sentinel Isolation:** Queries with `manufacturer: "none"` or `manufacturerSku: "-1"` MUST strip sentinels before matching so unbranded garments never suggest guides from unrelated unbranded garments as `EXACT_MANUFACTURER_SKU`.
2. **Calibration Grid Canvas Memory Guard:** Requests exceeding `10000 px` per side or `64 MP` total MUST fail fast with `422 CALIBRATION_GRID_TOO_LARGE` before allocating `sharp` buffers.
3. **Idempotency (`INV-SAFE-02`):** `POST /v1/print-specs/calibration-grid` deduplicates by SHA-256 `(widthInches, heightInches, minDpi, bleedMarginPx, safeMarginPx, requireAlpha, label)` (`putObjectIfAbsent`); `POST /v1/product-templates/{id}/zones/{placement}/verify-sample` enforces `Idempotency-Key` + `request_hash` (`201` created, `200` replay, `409 IDEMPOTENCY_KEY_CONFLICT`).
4. **Template/Offer Stale Eligibility Guard (`INV-CREATIVE-01`, `INV-PRINT-03`):** Editing dimensions on a `SAMPLE_VERIFIED` zone demotes provenance to `MANUAL_ESTIMATE`; stamping or refreshing a `ProductOffer`/`ProductBundle` from an updated template resets `READY_FOR_REVIEW` back to `DRAFT` if `publishingEligibility` degrades to `BLOCKED` or `SAMPLE_ONLY`.
5. **`PROVIDER_MODE` (`mock` | `sandbox` | `live`) & `DRY_RUN_PUBLISH`:** All new reuse suggestion, calibration grid generation, sample verification, and eligibility evaluation endpoints run 100% locally with zero external provider calls regardless of `PROVIDER_MODE`.

---

## 5. Acceptance Criteria (Given / When / Then)

- **AC-01 (Contracts, Events & Codegen Sync):** Given updated JSON Schema, OpenAPI (`creative-studio.yaml`, `merchandising.yaml`), and AsyncAPI (`events.yaml`), when `pnpm contracts:codegen`, `pnpm contracts:lint`, and `pnpm contracts:check` run, then all schemas compile cleanly with zero drift.
- **AC-02 (Sentinel-Safe Blank Reuse Suggestions):** Given two parsed `PrintSpecDocument` records—one tagged `Bella+Canvas` / `3001` (`t-shirt`) and one tagged `"none"` / `"none"`—when `GET /v1/print-specs/suggestions?category=t-shirt&manufacturer=Bella%2BCanvas&manufacturerSku=3001` runs, then the `Bella+Canvas 3001` guide returns as `EXACT_MANUFACTURER_SKU`, and querying with `manufacturer=none` never returns `EXACT_MANUFACTURER_SKU`.
- **AC-03 (Deterministic 300 DPI Calibration Grid & DoS Guard):** Given `POST /v1/print-specs/calibration-grid` with `{ widthInches: 12, heightInches: 16, minDpi: 300, requireAlpha: true }`, when executed, then `GET /v1/print-specs/calibration-grid/{contentHash}/image` serves a `3600×4800` RGBA PNG with transparent background; submitting `{ widthInches: 40, heightInches: 40, minDpi: 300 }` (`12000×12000`) returns `422 CALIBRATION_GRID_TOO_LARGE`.
- **AC-04 (Sample Verification Ledger & Provenance Upgrade):** Given an unverified `mug` template zone, when an `operator` calls `POST /v1/product-templates/{id}/zones/default/verify-sample` with `measuredWidthInches: 8.5, measuredHeightInches: 3.5, sampleOrderRef: 'GEL-TEST-001'`, then an immutable `SampleVerificationRecord` persists in `merchandising.template_sample_verifications`, `specProvenance` becomes `'SAMPLE_VERIFIED'`, `publishingEligibility` upgrades to `'LIVE_READY'`, `merchandising.product-template.sample-verified` emits, and duplicate `Idempotency-Key` replays `200` (`409` on mismatch).
- **AC-05 (Manual-Edit Demotion Guard):** Given a `SAMPLE_VERIFIED` `mug` zone, when an `operator` manually edits `widthInches` via template update without re-verifying, then `specProvenance` demotes to `'MANUAL_ESTIMATE'` and `publishingEligibility` reverts to `'SAMPLE_ONLY'`.
- **AC-06 (Tier 1 / Tier 2 / Tier 3 Publishing Gates):** Given unverified zones:
  - a `TIER_1_PLATEN` Offer (`t-shirt`) evaluates to `publishingEligibility: 'LIVE_READY'` with populated `unverifiedPrintSpecWarnings`;
  - a `TIER_2_GEOMETRY` Offer (`mug`) evaluates to `publishingEligibility: 'SAMPLE_ONLY'`;
  - a `TIER_3_STRUCTURAL` Offer (`AOP cut-and-sew`) evaluates to `publishingEligibility: 'BLOCKED'` and rejects `READY_FOR_REVIEW` transition with `422 UNVERIFIED_STRUCTURAL_PRINT_SPEC`.
- **AC-07 (`admin`-Only Override RBAC):** Given an unverified `TIER_2_GEOMETRY` template, when an `operator` calls `POST /v1/product-templates/{id}/spec-override`, the API returns `403`; when an `admin` calls it with a non-empty `reason`, `publishingEligibility` becomes `'LIVE_READY'`; calling it on `TIER_3_STRUCTURAL` returns `422`.
- **AC-08 (Dashboard Reuse, Calibration Grid, Sample Log & Supplier Inquiry UX):** Given a template in Step 4/5 with `0` attached guides, `apps/dashboard` surfaces matching reusable specs (`Reuse This Guide`), a **Download Calibration Grid (300 DPI PNG)** action, a **Copy Supplier Spec Inquiry** button (pre-filled with `productUid`, family name, and missing placements), a **Log Sample Verification** modal, and `LIVE_READY` / `SAMPLE_ONLY` / `BLOCKED` badges across Templates, Offers, and Bundles.
- **AC-09 (Cross-Schema Isolation & Clean Architecture):** Given Drizzle migrations `0005` (`creative`) and `0003` (`merchandising`), `tests/architecture/adl.test.ts` and `pnpm arch:check` confirm zero cross-schema foreign keys or cross-service imports.
- **AC-10 (Full Verification Gate):** Given all unit, integration, contract, architecture, and Playwright E2E checks, when `pnpm verify` executes, then it exits `0`.

---

## 6. Beads Decomposition Checklist

- [x] Spec linked to Beads Epic (`cilqe-4p6` — `specs/features/011-blank-spec-reuse-calibration-samples-and-publish-gates/spec.md`)
- [x] Bead 1 (`011-B1`, Contracts & Shared Eligibility Policy): Update `contracts/jsonschema/`, `contracts/openapi/`, `contracts/asyncapi/`, extend `@cilqe/domain-primitives/print-spec-policy` with `evaluatePublishingEligibility`, and run `pnpm contracts:codegen`
- [x] Bead 2 (`011-B2`, `creative-studio` Reuse Library & Calibration Grid): Add Drizzle migration `0005_print_spec_blank_matching.sql`, `GET /v1/print-specs/suggestions`, and `SharpCalibrationGridAdapter` + `/v1/print-specs/calibration-grid*` endpoints (blocked by `011-B1`)
- [x] Bead 3 (`011-B3`, `merchandising` Sample Ledger & Publish Gates): Add Drizzle migration `0003_template_sample_verifications.sql`, sample verification endpoints + AsyncAPI event, manual-edit demotion, `publishingEligibility` enforcement (`422 UNVERIFIED_STRUCTURAL_PRINT_SPEC`), and `admin` override route (blocked by `011-B1`)
- [x] Bead 4 (`011-B4`, `apps/dashboard` Step 4/5 Reuse, Calibration & Inquiry UX): Add suggestion cards, Calibration Grid download, Sample Verification modal, and Supplier Inquiry copy helper in Template Wizard (blocked by `011-B2`, `011-B3`)
- [x] Bead 5 (`011-B5`, `apps/dashboard` Offer/Bundle & HITL Eligibility Badges): Surface `publishingEligibility` and `unverifiedPrintSpecWarnings` banners/gates on Offers, Bundles, and review queues (blocked by `011-B3`, `011-B4`)
- [x] Bead 6 (`011-B6`, QA & Verification): Run `qa-verify` (`AC-01`–`AC-10` traceability, Playwright E2E, and `pnpm verify`) (blocked by `011-B5`)
