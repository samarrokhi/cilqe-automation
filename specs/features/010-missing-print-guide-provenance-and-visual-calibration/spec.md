# Feature Spec 010: Missing Print Guide Provenance, Visual Photo Calibration & Zero-Guide Mockup Guardrails

- **Status:** Implemented
- **Owner:** Product / Creative / Merchandising / Platform
- **Affected Bounded Contexts:** `creative-studio`, `merchandising`, `workflows`, `dashboard`
- **Related ADRs:** [0012-missing-print-guide-triage-and-synthetic-visual-guides](../../architecture/0012-missing-print-guide-triage-and-synthetic-visual-guides.md), [0009-guided-multimodal-ai-mockups](../../architecture/0009-guided-multimodal-ai-mockups.md), [0008-cilqe-product-template-wizard-and-print-spec-parsing](../../architecture/0008-cilqe-product-template-wizard-and-print-spec-parsing.md)
- **Auth Dependency:** [002-dashboard-auth](../002-dashboard-auth/spec.md) (`@cilqe/auth` JWT identity & RBAC)
- **Beads Epic:** `cilqe-w4n` (`cilqe-w4n.1` – `cilqe-w4n.6`)

---

## 1. Problem & Goal

In the Print-on-Demand (POD) industry, supplier catalog APIs (including Gelato Product Catalog API v3, which returns `contentAreas: []` on apparel and drinkware) and newly onboarded blanks frequently lack downloadable PDF or image printing guides. Inspecting `print-profile.ts`, `product-template.ts`, `Step4PrintZonesStudio.tsx`, and `gemini-mockup.adapter.ts` reveals four concrete product and engineering gaps:

1. **Opaque Print-Spec Provenance & Risk:** `PrintProfileDto` tracks `source: 'DYNAMIC_VARIANT' | 'CATEGORY_FALLBACK'`, but once `ProductTemplatePrintZone` records are persisted onto `CilqeProductTemplate`, a supplier-PDF-backed zone, an attribute-derived zone, a category fallback, and a manual operator estimate look identical—giving downstream Offer/Bundle creators and Stage 3 HITL reviewers no confidence or risk signal.
2. **Misleading Zero-Guide Gemini Prompt:** When no `PrintSpecDocument` is attached (`guides.length === 0`), `GeminiMockupAdapter.generateGuidedMockup` still sends `"Place the artwork at the exact position, orientation, and relative scale indicated by the Print Guides..."`, offering zero structured anatomical or geometric fallback rules for the category and placement.
3. **No Visual Print-Zone Calibration Fallback in Wizard Step 4:** When a supplier provides no guide PDF/image, `Step4PrintZonesStudio` only lets the operator type raw `widthInches`/`heightInches` numbers and free-text `placementNotes`, without allowing them to visually draw the printable rectangle, anchor mode, and exclusion zones (collar, kangaroo pocket, mug handle, camera cutout) directly over a reference photo.
4. **No Defensive Pre-Flight Margin Buffer for Unverified Specs:** Artwork validated against estimated/unverified print dimensions currently uses the same `safeMarginPx` and edge checks as supplier-verified specs, increasing the risk of visibly crooked frames or clipped typography when fulfillment partner templates shift by a few millimeters.

### Goal
1. **Shared Pure Print-Spec Risk & Provenance Policy (`@cilqe/domain-primitives/print-spec-policy`):**
   - Introduce canonical `PrintSpecRiskTier`, `PrintSpecProvenance`, `PrintAnchorMode`, `PrintExclusionZoneKind`, `NormalizedPrintRegion`, `PrintExclusionZone`, and `PrintZoneVisualCalibration` primitives plus deterministic `classifyPrintSpecRiskTier`, `derivePrintSpecProvenance`, `validateNormalizedPrintRegion`, and `getAnatomicalPlacementGuidance` helpers shared between backend services and `apps/dashboard`.
2. **Synthetic Visual Guide Overlay, Pre-Flight Tightening & Zero-Guide Prompt Branching (`services/creative-studio`):**
   - Extend `evaluateArtworkPreflight` (`sharp` + domain entity) to apply a `1.5x` safe-margin buffer (`unverifiedSafeMarginApplied: true`) and detect hard rectangular borders near the outer `2%` artwork perimeter (`hardBorderNearEdgeWarning: true`) when `specProvenance` is neither `SUPPLIER_GUIDE` nor `SAMPLE_VERIFIED`.
   - Render an ephemeral annotated synthetic visual guide PNG (`SharpSyntheticGuideAdapter` inside `infrastructure/adapters/imaging/`) from `visualCalibration` when `printGuides.length === 0`, and branch `GeminiMockupAdapter.generateGuidedMockup` to inject either the synthetic guide (with explicit strip-overlay rules) or structured category+placement anatomical guidance.
   - Support deterministic visual-region placement in `PROVIDER_MODE=mock` when `visualCalibration` is present.
3. **Provenance & Visual Calibration Persistence (`services/merchandising` & `services/workflows`):**
   - Persist optional `specProvenance`, `riskTier`, and `visualCalibration` on `ProductTemplatePrintZone` inside `CilqeProductTemplate`, with backwards-compatible rehydration for legacy templates and propagation across `MockupRenderWorkflowInput` and `CreativeStudioActivities`.
4. **Wizard Step 4 Visual Calibration & Provenance UX (`apps/dashboard`):**
   - Display risk-tier and provenance badges on each print side in `Step4PrintZonesStudio`, surface a **"No Supplier Guide? Mark Print Area Visually"** interactive canvas overlay on the active reference photo (drag/resize printable box, pick anchor mode, add exclusion zones), and display pre-flight warnings for unverified safe zones / hard outer borders.

### Explicit Non-Goals
- Cross-blank / manufacturer-SKU guide reuse suggestions, 300 DPI calibration grid artwork generation, physical sample verification records, and Tier 2/3 live publishing blocks (covered in [Spec 011](../011-blank-spec-reuse-calibration-samples-and-publish-gates/spec.md)).
- Automated web scraping of external supplier portals or dieline repositories.
- 3D UV-unwrapped garment simulation or external PSD mockup SaaS integrations.

---

## 2. Ubiquitous Language & Domain Rules

All terms follow [glossary.md](../../domain/glossary.md) and invariants in [invariants.md](../../domain/invariants.md) (`INV-PRINT-01`, `INV-PRINT-02`, `INV-PRINT-03`, `INV-CREATIVE-01`, `INV-SAFE-01`, `INV-AUTH-01`).

- **`PrintSpecRiskTier`:** `'TIER_1_PLATEN' | 'TIER_2_GEOMETRY' | 'TIER_3_STRUCTURAL'`
- **`PrintSpecProvenance`:** `'SUPPLIER_GUIDE' | 'SAMPLE_VERIFIED' | 'MANUFACTURER_SKU_INHERITED' | 'DYNAMIC_DIMENSIONS' | 'VISUAL_CALIBRATED' | 'MANUAL_ESTIMATE' | 'CATEGORY_FALLBACK'`
- **`PrintAnchorMode`:** `'TOP_CENTER' | 'CENTER' | 'BOTTOM_CENTER' | 'FULL_WRAP'`
- **`PrintExclusionZoneKind`:** `'COLLAR' | 'POCKET' | 'SEAM' | 'HANDLE' | 'CAMERA_CUTOUT' | 'RIM' | 'CUSTOM'`
- **`NormalizedPrintRegion`:** `{ xNorm: number; yNorm: number; widthNorm: number; heightNorm: number; rotationDeg?: number; anchorMode: PrintAnchorMode }`
- **`PrintExclusionZone`:** `{ kind: PrintExclusionZoneKind; label?: string | null; xNorm: number; yNorm: number; widthNorm: number; heightNorm: number }`
- **`PrintZoneVisualCalibration`:** `{ referencePhotoId: string; region: NormalizedPrintRegion; exclusionZones?: PrintExclusionZone[]; updatedAt: string }`

### Domain Rules & Invariants

1. **Deterministic Risk-Tier Classification (`classifyPrintSpecRiskTier`):**
   - Given `(category, familyName?, catalogUid?, printPlacementLabel?, familyAttributes?)`:
     - Returns `'TIER_3_STRUCTURAL'` if joined attributes/labels match `/all[-_\s]?over|aop|cut[-_\s]?and[-_\s]?sew|photobook|hardcover|book|die[-_\s]?cut|packaging|box|calendar/i`.
     - Returns `'TIER_2_GEOMETRY'` if `category` is `'mug' | 'phone-case' | 'pillow' | 'uncategorized'`, or if `GarmentPrint` / `printPlacementLabel` contains embroidery tokens (`_emb` or `/embroid/i`).
     - Returns `'TIER_1_PLATEN'` for standard DTG/DTF `'t-shirt' | 'hoodie' | 'tote'` and flat `'poster'` blanks without structural/embroidery indicators.

2. **Provenance Derivation & Precedence (`derivePrintSpecProvenance`):**
   - Explicit `'SAMPLE_VERIFIED'` and `'MANUFACTURER_SKU_INHERITED'` states take precedence unless invalidated by manual dimension changes or attached guide changes.
   - When `printSpecIds.length > 0`, provenance resolves to `'SUPPLIER_GUIDE'`.
   - When `printSpecIds.length === 0`:
     - If a valid `visualCalibration` is attached, provenance resolves to `'VISUAL_CALIBRATED'`.
     - Else if dimensions match an unedited `DYNAMIC_VARIANT` `PrintProfile`, provenance resolves to `'DYNAMIC_DIMENSIONS'`.
     - Else if dimensions equal the baseline category preset, provenance resolves to `'CATEGORY_FALLBACK'`.
     - Else provenance resolves to `'MANUAL_ESTIMATE'`.
   - Legacy `ProductTemplatePrintZone` objects missing `specProvenance` MUST rehydrate deterministically as `'SUPPLIER_GUIDE'` if `(printSpecIds.length > 0 || Boolean(printSpecId))`, otherwise `'MANUAL_ESTIMATE'`.

3. **Normalized Photo-Space Coordinate Invariants:**
   - All `NormalizedPrintRegion` and `PrintExclusionZone` boxes MUST satisfy:
     - `0 <= xNorm < 1` and `0 <= yNorm < 1`
     - `widthNorm > 0` and `heightNorm > 0`
     - `xNorm + widthNorm <= 1.0001` and `yNorm + heightNorm <= 1.0001` (clamped cleanly to `1` for floating-point rounding)
     - Optional `rotationDeg` within `[-45, 45]` (default `0`).
   - Invalid coordinates MUST be rejected with `400 INVALID_VISUAL_CALIBRATION`.

4. **Expanded Unverified Safe Zone & Hard-Border Detection (`INV-PRINT-02`, `INV-PRINT-03`):**
   - When `specProvenance` is not `'SUPPLIER_GUIDE'` or `'SAMPLE_VERIFIED'`, `evaluateArtworkPreflight` MUST scale `effectiveSafeMarginPx = clampSafeMargin(round(baseSafeMarginPx * 1.5))` (never exceeding `20%` of the shorter pixel edge) and report `unverifiedSafeMarginApplied: true`.
   - During `ArtworkPackage` upload inspection (`sharp`), inspect the outer `2%` perimeter ring of pixels: if `> 70%` of perimeter pixels have `alpha > 200` (a full-bleed rectangular border or frame), record `hardBorderNearEdgeWarning: true` on `ArtworkPreflightCheckDto` / `ArtworkPackageDto` so the Dashboard warns operators before using framed artwork on unverified specs.

5. **Ephemeral Synthetic Visual Guide & Zero-Guide Gemini Prompting (`INV-CREATIVE-01`, `INV-SAFE-01`):**
   - Raw `ProductReferencePhoto` blobs in MinIO/S3 MUST remain immutable (`INV-CREATIVE-01`). When `printGuides.length === 0` and `visualCalibration` is supplied, `SharpSyntheticGuideAdapter` renders an ephemeral annotated PNG overlay (`cyan` dashed printable box, `amber` hatched exclusion zones, anchor marker, and `W×H in` label) in memory and attaches it to the Gemini multimodal payload with explicit instructions not to render guide lines in the output (`usedSyntheticGuide: true`).
   - When `printGuides.length === 0` and `visualCalibration` is absent, `GeminiMockupAdapter.generateGuidedMockup` MUST omit `"indicated by the Print Guides"` and inject deterministic anatomical placement rules from `getAnatomicalPlacementGuidance(category, placement)` (e.g., DTG front chest `2.5–3 in` below collar seam, hoodie front clear of kangaroo pocket, mug centered opposite handle).
   - In `PROVIDER_MODE=mock`, if `visualCalibration` is provided, deterministic `sharp` compositing places the artwork strictly inside `(xNorm, yNorm, widthNorm, heightNorm)` on the reference photo with zero outbound calls (`engine: 'GEMINI_MOCK'`).

6. **RBAC (`INV-AUTH-01`):**
   - `viewer` can read templates, reference photos, and print profiles; `operator` and `admin` can save `visualCalibration` on templates, upload artwork, and invoke `POST /v1/mockups/guided-preview` / `POST /v1/mockup-jobs`.

---

## 3. Contract & Schema Changes

- **JSON Schema (`contracts/jsonschema/domain-primitives.json`) + `scripts/codegen.mjs`:**
  - Add enums:
    - `PrintSpecRiskTier`: `['TIER_1_PLATEN', 'TIER_2_GEOMETRY', 'TIER_3_STRUCTURAL']`
    - `PrintSpecProvenance`: `['SUPPLIER_GUIDE', 'SAMPLE_VERIFIED', 'MANUFACTURER_SKU_INHERITED', 'DYNAMIC_DIMENSIONS', 'VISUAL_CALIBRATED', 'MANUAL_ESTIMATE', 'CATEGORY_FALLBACK']`
    - `PrintAnchorMode`: `['TOP_CENTER', 'CENTER', 'BOTTOM_CENTER', 'FULL_WRAP']`
    - `PrintExclusionZoneKind`: `['COLLAR', 'POCKET', 'SEAM', 'HANDLE', 'CAMERA_CUTOUT', 'RIM', 'CUSTOM']`
  - Add DTOs: `NormalizedPrintRegionDto`, `PrintExclusionZoneDto`, `PrintZoneVisualCalibrationDto`.
  - Extend `ProductTemplatePrintZoneDto` with optional `specProvenance?: PrintSpecProvenance`, `riskTier?: PrintSpecRiskTier`, `visualCalibration?: PrintZoneVisualCalibrationDto | null`.
  - Extend `ArtworkPreflightCheckDto` with optional `unverifiedSafeMarginApplied?: boolean`, `hardBorderNearEdgeWarning?: boolean`.
  - Extend `ArtworkPackageDto` with optional `hardBorderNearEdgeWarning?: boolean`.
  - Extend `GenerateGuidedMockupPreviewRequest` and `CreateMockupRenderJobRequest` with optional `specProvenance?: PrintSpecProvenance`, `visualCalibration?: PrintZoneVisualCalibrationDto | null`.
  - Extend `GenerateGuidedMockupPreviewResponseDto` with optional `usedSyntheticGuide?: boolean`.
- **OpenAPI (`contracts/openapi/creative-studio.yaml` v0.6.0 → v0.7.0, `contracts/openapi/merchandising.yaml` v0.4.0 → v0.5.0):**
  - Mirror updated request/response schemas on `POST /v1/artwork-packages`, `POST /v1/mockups/guided-preview`, `POST /v1/mockup-jobs`, and `/v1/product-templates*`.
- **AsyncAPI (`contracts/asyncapi/events.yaml`):**
  - No breaking event changes required.
- **Temporal (`packages/temporal-contracts/src/index.ts`):**
  - Extend `MockupRenderWorkflowInput` and `CreativeStudioActivities` (`renderStudioComposite`, `generateAiLifestyleScene`) with optional `specProvenance` and `visualCalibration`.
- **Database Schema:**
  - No new tables or SQL migrations required; `merchandising.product_templates.print_zones` JSONB stores the new optional fields backwards-compatibly.

---

## 4. Edge Cases, Failure Modes & Provider Safety

1. **Legacy `ProductTemplatePrintZone` Rehydration:** Existing rows in `merchandising.product_templates` lacking `specProvenance`, `riskTier`, or `visualCalibration` MUST rehydrate cleanly on read/update without schema migration errors.
2. **Deleted `visualCalibration.referencePhotoId`:** If the operator deletes the reference photo bound to `visualCalibration.referencePhotoId`, `GenerateGuidedMockupPreviewUseCase` MUST fall back gracefully to the primary active zone photo (or emit a non-fatal warning) instead of crashing with `500`.
3. **Gemini Multimodal Attachment Cap:** Even when appending a synthetic visual guide PNG, total attachments (`referencePhotos <= 4` + `printGuides/syntheticGuide <= 4` + `swatch <= 1` + `artwork = 1`) MUST stay `<= 10` (below `gemini-nano-banana-2.1`'s 14-attachment limit).
4. **Out-of-Bounds / NaN Drag Coordinates:** Frontend clamping plus server-side AJV + domain validation reject inverted (`widthNorm <= 0`) or out-of-bounds (`xNorm + widthNorm > 1`) regions with `400 INVALID_VISUAL_CALIBRATION`.
5. **`PROVIDER_MODE` (`mock` | `sandbox` | `live`):** `PROVIDER_MODE=mock` executes real local `sharp` synthetic-overlay compositing and region-bounded placement with zero outbound network calls (`engine: 'GEMINI_MOCK'`); `sandbox`/`live` enforces `GEMINI_API_KEY` presence and strips guide markings from generated imagery.

---

## 5. Acceptance Criteria (Given / When / Then)

- **AC-01 (Contracts & Codegen Sync):** Given the updated schemas in `contracts/jsonschema/domain-primitives.json`, `contracts/openapi/creative-studio.yaml`, `contracts/openapi/merchandising.yaml`, and `packages/temporal-contracts/`, when `pnpm contracts:codegen`, `pnpm contracts:lint`, and `pnpm contracts:check` run, then all checks exit `0` with zero drift.
- **AC-02 (Shared Risk-Tier & Provenance Policy Parity):** Given `classifyPrintSpecRiskTier` and `derivePrintSpecProvenance` in `@cilqe/domain-primitives/print-spec-policy`, when evaluated for a standard cotton tee (`TIER_1_PLATEN`), an 11oz ceramic mug or embroidered cap (`TIER_2_GEOMETRY`), and an AOP cut-and-sew hoodie or hardcover photobook (`TIER_3_STRUCTURAL`), then backend services and `apps/dashboard` produce identical classifications and provenance precedence.
- **AC-03 (Normalized Coordinate Validation):** Given a `POST /v1/mockups/guided-preview` or template update carrying `visualCalibration.region` with `xNorm: 0.8, widthNorm: 0.4` (`xNorm + widthNorm > 1`), when validated, then the API returns `400 INVALID_VISUAL_CALIBRATION`.
- **AC-04 (Synthetic Visual Guide Overlay & Mock Placement):** Given `printGuides: []` and a valid `visualCalibration` (`region` + `exclusionZones`), when `POST /v1/mockups/guided-preview` runs in `PROVIDER_MODE=mock`, then `SharpSyntheticGuideAdapter` renders the annotated guide overlay in memory, `Sharp`/mock compositing places artwork inside `region`, `usedSyntheticGuide` is `true`, and the stored `ProductReferencePhoto` in MinIO/S3 remains unmodified.
- **AC-05 (Zero-Guide Anatomical Prompt Branching):** Given `printGuides: []` and `visualCalibration: null`, when `GeminiMockupAdapter.generateGuidedMockup` builds the prompt for `t-shirt` (`default`), then the prompt MUST NOT reference `"Print Guides"` and MUST include category+placement anatomical rules (collar clearance, torso centering, clear of seams).
- **AC-06 (Unverified Safe-Margin & Hard-Border Pre-Flight):** Given an artwork PNG with a solid opaque outer `2%` border frame validated against a zone with `specProvenance: 'MANUAL_ESTIMATE'`, when `evaluateArtworkPreflight` runs, then `unverifiedSafeMarginApplied` is `true` (`1.5x` safe margin applied) and `hardBorderNearEdgeWarning` is `true`.
- **AC-07 (Backwards-Compatible Template Provenance & Rehydration):** Given a legacy `CilqeProductTemplate` JSONB record without `specProvenance` or `riskTier`, when rehydrated via `CilqeProductTemplate.rehydrate`, then zones with `printSpecIds` default to `SUPPLIER_GUIDE`, zones without guides default to `MANUAL_ESTIMATE`, and `riskTier` is computed deterministically.
- **AC-08 (Temporal Workflow Propagation):** Given a `MockupRenderJob` launched with `specProvenance` and `visualCalibration`, when `mockupRenderWorkflow` executes, then `CreativeStudioActivities` receives both fields and passes `@temporalio/testing` determinism checks.
- **AC-09 (Wizard Step 4 Visual Calibration & Badges UX):** Given a product family with `0` uploaded print guides in `Step4PrintZonesStudio`, when an `operator` inspects the zone, then provenance/risk badges are visible and the **"Mark Print Area Visually"** interactive overlay lets the operator drag/resize the printable box, set `anchorMode`, add exclusion zones, save, and generate a guided preview.
- **AC-10 (Architecture & Full Verification Gate):** Given all changes implemented, when `pnpm arch:check`, unit/server/workflow/harness tests, and `pnpm verify` run, then all suites pass with `sharp` confined to `services/creative-studio/src/infrastructure/adapters/`.

---

## 6. Beads Decomposition Checklist

- [x] Spec approved and linked to Beads Epic (`cilqe-w4n` — `specs/features/010-missing-print-guide-provenance-and-visual-calibration/spec.md`)
- [x] Bead 1 (`010-B1`, Contracts & Shared Policy): Update `contracts/jsonschema/`, `contracts/openapi/`, `packages/temporal-contracts/`, add `@cilqe/domain-primitives/print-spec-policy` + parity tests, and run `pnpm contracts:codegen`
- [x] Bead 2 (`010-B2`, `creative-studio` Synthetic Guide, Pre-Flight & Gemini Fallback): Implement `SharpSyntheticGuideAdapter`, unverified safe-margin & hard-border pre-flight checks, zero-guide anatomical prompt branching, and mock-mode region placement (blocked by `010-B1`)
- [x] Bead 3 (`010-B3`, `merchandising` Provenance & Visual Calibration): Extend `CilqeProductTemplate` normalization, provenance derivation, risk-tier computation, and legacy JSONB rehydration (blocked by `010-B1`)
- [x] Bead 4 (`010-B4`, `services/workflows` Propagation): Thread `specProvenance` and `visualCalibration` through `mockupRenderWorkflow` and `CreativeStudioActivities` + determinism tests (blocked by `010-B1`, `010-B2`)
- [x] Bead 5 (`010-B5`, `apps/dashboard` Step 4 Visual Calibration & Badges): Add provenance/risk badges, interactive reference-photo print-box & exclusion-zone calibrator, and pre-flight warnings in `Step4PrintZonesStudio` (blocked by `010-B2`, `010-B3`, `010-B4`)
- [x] Bead 6 (`010-B6`, QA & Verification): Run `qa-verify` (`AC-01`–`AC-10` traceability, Playwright E2E, and `pnpm verify`) (blocked by `010-B5`)
