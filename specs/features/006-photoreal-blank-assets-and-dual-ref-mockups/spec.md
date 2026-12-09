# Feature Spec 006: Photoreal Blank Asset Packs, Textile-Aware Compositor & Dual-Reference Lifestyle Mockups

- **Status:** Implemented
- **Owner:** Creative / Merchandising / Platform
- **Affected Bounded Contexts:** `creative-studio`, `workflows`, `dashboard`
- **Related ADRs:** [0007-photoreal-blank-asset-packs-and-dual-ref-lifestyle](../../architecture/0007-photoreal-blank-asset-packs-and-dual-ref-lifestyle.md), [0006-template-less-creative-studio-and-retail-pricing](../../architecture/0006-template-less-creative-studio-and-retail-pricing.md)
- **Auth Dependency:** [002-dashboard-auth](../002-dashboard-auth/spec.md) (`@cilqe/auth` JWT identity & RBAC)
- **Beads Epic:** `cilqe-ql5` (`cilqe-ql5.1` – `cilqe-ql5.6`)

---

## 1. Problem & Goal

Stage 2 ([Spec 005](../005-template-less-artwork-mockups-and-pricing/spec.md)) established template-less `PrintProfile` pre-flight validation, `MockupRenderJob` orchestration, and margin-guarded `ProductOffer` / `ProductBundle` staging. However, `SharpMockupCompositorAdapter` currently composites artwork onto flat synthetic SVG silhouettes, creating three gaps for real storefront merchandising:

1. **Unrealistic Flat Packshots & Weak AI Reference:** SVG silhouettes lack collar ribbing, garment seams, torso taper, fabric weave, and wrinkle folds—producing synthetic PDP swatches and giving `GeminiMockupAdapter` a flat reference image that degrades lifestyle realism.
2. **Textile-Pattern Mismatch Across Colorways:** Recoloring a single base photo via `colorHex` breaks when a blank family spans distinct textile finishes (`SOLID` cotton vs. `HEATHER` marled knit vs. `GARMENT_DYED` vs. `PATTERNED` camo/tie-dye/raglan).
3. **Missing Blank Onboarding & Readiness Loop:** Operators have no UI or API to upload photographed studio blanks (e.g., Gelato catalog flat-lays + PDF print specs), calibrate print zones once, preview swatches live, or see which blank families and colorways are `PHOTOREAL_READY` before launching designs.

### Goal
1. **Two-Loop Product Catalog Experience (`apps/dashboard`):**
   - **Slow Loop (Once per Blank Family):** Surface `BlankReadinessStatus` badges on `/raw-products`, add `/studio/blanks` (**Blank Asset Calibration**) to upload front/back blank photos by `TextilePattern` or exact `colorSlug`, auto-fit torso geometry & wrinkle maps, drag/confirm the print box, and test live swatch recoloring before saving.
   - **Fast Loop (Daily Merchandising):** In `/offers/[id]` and `/bundles/[id]`, automatically resolve each selected colorway's `TextilePattern` and readiness tier, warn inline when a `PATTERNED` colorway (e.g., `Camo`) lacks an exact photo, render `$0` photoreal `STUDIO_2D` packshots for all colorways, and allow selecting 1–2 hero colorways for dual-reference `AI_LIFESTYLE` generation.
2. **Persisted `StudioBlankBase` & Content-Addressed `BlankAssetPack` (`services/creative-studio`):**
   - Store `StudioBlankBase` records + `BlankGeometryCalibration` in `creative.studio_blank_bases`, backed by pre-computed `BlankAssetPack` PNGs (`base.png`, `mask.png`, `displacement.png`, `lighting.png`) in MinIO/S3 (`blanks/${contentHash}/...`).
   - Implement a 3-tier textile resolver (`NONE` exact photo -> `RECOLOR` textile-finish base -> `SVG` category fallback) and deterministic `TextilePattern` inference from Gelato attributes.
3. **Pure TypeScript `sharp` Warp Compositor & Dual-Reference Gemini Adapter:**
   - Replace SVG-only compositing for calibrated blanks with vectorized TypeScript `Float32Array` bilinear warping over `sharp` raw buffers: torso contour/taper fit, cylindrical drape foreshortening, pre-computed wrinkle gradient displacement, luminance-preserving tone curves, and substrate-aware DTG ink shading.
   - Upgrade `GeminiMockupAdapter` to send both the photorealistic `STUDIO_2D` composite and the original crisp `ArtworkPackage` bytes alongside `colorName` and `textilePattern`.
4. **Propagate Textile Context Across Temporal Workflows (`packages/temporal-contracts` & `services/workflows`):**
   - Carry `blankFamilyKey`, `colorName`, `colorSlug`, and `textilePattern` cleanly through `MockupRenderWorkflowInput` and `CreativeStudioActivities`.

### Explicit Non-Goals
- Driving or scraping the Gelato Dashboard UI (`dashboard.gelato.com`) via browser automation or `ecommerce.gelatoapis.com/v1/templates`.
- 3D/Blender garment simulation or running a Python/NumPy runtime inside production Docker containers.
- Third-party PSD mockup SaaS integrations (Dynamic Mockups / SudoMock remain future swappable adapters behind `MockupCompositorPort`).
- Stage 3 HITL queue, Slack interactive approvals, Shopify Admin GraphQL publishing, or Gelato Orders API v4 submission.

---

## 2. Ubiquitous Language & Domain Rules

All terms follow [glossary.md](../../domain/glossary.md) and invariants in [invariants.md](../../domain/invariants.md).

- **`TextilePattern`:** `'SOLID' | 'HEATHER' | 'GARMENT_DYED' | 'PATTERNED' | 'RIGID'`
- **`BlankTintMode`:** `'NONE' | 'RECOLOR' | 'SVG'`
- **`BlankReadinessStatus`:** `'PHOTOREAL_READY' | 'PARTIAL' | 'SVG_FALLBACK'`
- **`BlankAssetPackKeys`:** `{ baseImageKey, maskImageKey, displacementMapKey, lightingMapKey }`
- **`BlankGeometryCalibration`:** `{ centerXSlope, centerXIntercept, widthSlope, widthIntercept, refWidthPx, drapeCurveFactor, wrinkleScalePx, inkProfile: 'LIGHT' | 'DARK' | 'AUTO' }`

### Domain Rules & Invariants
1. **Deterministic `TextilePattern` Inference:**
   - Given `(category, colorName, fabricType?)`, `inferTextilePattern`:
     - Returns `'RIGID'` for `'mug' | 'poster' | 'phone-case'`.
     - Returns `'PATTERNED'` if `colorName` matches `/camo|camouflage|tie[-\s_]?dye|stripe[ds]?|raglan|ringer|color[-\s_]?block|splatter|animal/i`.
     - Returns `'HEATHER'` if `colorName` or `fabricType` matches `/heather|melange|marl|tri[-\s_]?blend|sport[-\s_]?gr[ae]y|ash|oatmeal/i`.
     - Returns `'GARMENT_DYED'` if `colorName` or `fabricType` matches `/garment[-\s_]?dyed|pigment|mineral|acid[-\s_]?wash|vintage\s?wash/i`.
     - Defaults to `'SOLID'`.
2. **3-Tier Blank Resolution Priority (`resolveStudioBlankBase`):**
   - Given `(blankFamilyKey?, category, view, colorSlug?, textilePattern?)`:
     - **Tier 1 (`NONE`):** Persisted active base matching `(blankFamilyKey, view, colorSlug)` where `tintMode === 'NONE'`.
     - **Tier 2 (`RECOLOR`):** Persisted active base matching `(blankFamilyKey, view, textilePattern)` where `tintMode === 'RECOLOR'`, falling back to `(blankFamilyKey, view, 'SOLID')` or any active `RECOLOR` base for that `(blankFamilyKey, view)` across non-`PATTERNED` finishes; never silently using `'HEATHER'` or `'SOLID'` to render `'PATTERNED'` without flagging `missingPatternOverride: true`.
     - **Tier 3 (`SVG`):** Static baseline category fallback from `STUDIO_BLANK_BASES` (`tintMode: 'SVG'`) so uncalibrated blanks remain renderable.
3. **Studio Backdrop & Calibration Validation (`POST /v1/studio-bases`):**
   - Uploaded blank photos (`PNG`, `JPEG`, `WebP`, `<= 25 MB`, `>= 800×800` px) must have a clean uniform light studio background (corner luminance `>= 235` across outer border samples) or existing transparent alpha channel; opaque dark/busy backgrounds are rejected with `422 INVALID_BLANK_BACKGROUND`.
   - Calibration fits linear `centerX(y)` and `width(y)` across torso rows where garment width is measurable, computes 3-band Gaussian luminance separation (`radius 45`, `6`, `2.5`) into 2-channel `(dx, dy)` wrinkle displacement + normalized lighting/weave maps, and normalizes output canvas to `1000×1000` (or `1200×1200`) PNG assets.
4. **Substrate-Aware DTG Ink & Opaque-Box Preflight Warning (`INV-PRINT-02`):**
   - `ArtworkPackage` pre-flight computes `opaquePixelRatio` on alpha-channel uploads for DTG apparel (`t-shirt`, `hoodie`, `tote`): if `opaquePixelRatio > 0.95`, pre-flight still passes when `hasAlpha === true` (e.g., full-bleed photographic prints), while recording a non-blocking `opaqueBackgroundWarning: true` so the Dashboard warns operators before printing onto light or patterned tees.
   - Runtime compositor selects substrate ink blending from target `colorHex` luminance (`Y`):
     - **Light (`Y > 0.65`):** Stronger fabric-weave & fold multiplication so bright cotton absorbs ink naturally.
     - **Dark (`Y < 0.25`) or `PATTERNED`:** Opaque white-underbase simulation (preserves artwork vibrancy over camo/dark dye) with gentle fold highlight overlay.
5. **Content-Addressed Immutability & Cache Safety (`INV-CREATIVE-01`):**
   - `BlankAssetPack` files are written once under `blanks/${contentHash}/{base,mask,displacement,lighting}.png` using `putObjectIfAbsent`.
   - Updating `printZone` or `geometryCalibration` via `PATCH /v1/studio-bases/{id}/calibration` updates the DB row and `updatedAt`/`calibrationVersion` without mutating historical `MockupAsset` objects; the compositor's LRU cache keys entries by `${id}:${calibrationVersion}`.
6. **RBAC Matrix (`INV-AUTH-01`):**
   - `viewer`: `GET /v1/studio-bases`, `GET /v1/studio-bases/{id}`, `GET /v1/studio-bases/{id}/image`, `POST /v1/studio-bases/readiness`.
   - `operator`: All `viewer` actions + `POST /v1/studio-bases`, `PATCH /v1/studio-bases/{id}/calibration`, `POST /v1/studio-bases/{id}/preview`, `POST /v1/mockup-jobs`.
   - `admin`: All `operator` actions + `DELETE /v1/studio-bases/{id}` (soft-deactivates or deletes if unreferenced; never deletes MinIO objects referenced by existing `MockupAsset`s).

---

## 3. Contract & Schema Changes

### 3.1 JSON Schema (`contracts/jsonschema/domain-primitives.json`) + `scripts/codegen.mjs`
- **Add Enums:**
  - `TextilePattern`: `['SOLID', 'HEATHER', 'GARMENT_DYED', 'PATTERNED', 'RIGID']`
  - `BlankTintMode`: `['NONE', 'RECOLOR', 'SVG']`
  - `BlankReadinessStatus`: `['PHOTOREAL_READY', 'PARTIAL', 'SVG_FALLBACK']`
- **Add / Extend DTOs (backwards-compatible optional fields where existing consumers exist):**
  - `BlankAssetPackKeysDto`: `{ baseImageKey, maskImageKey, displacementMapKey, lightingMapKey }`
  - `BlankGeometryCalibrationDto`: `{ centerXSlope, centerXIntercept, widthSlope, widthIntercept, refWidthPx, drapeCurveFactor, wrinkleScalePx, inkProfile }`
  - Extend `StudioBlankBaseDto`: add optional `blankFamilyKey?: string | null`, `textilePattern?: TextilePattern`, `colorSlug?: string | null`, `tintMode?: BlankTintMode`, `assetPackKeys?: BlankAssetPackKeysDto | null`, `geometryCalibration?: BlankGeometryCalibrationDto | null`, `calibrationVersion?: number`, `isActive?: boolean`, `createdAt?: string`, `updatedAt?: string`.
  - Extend `MockupRenderColorInputDto` / `CreateMockupRenderJobRequest`: add optional `blankFamilyKey?: string | null` on job request and optional `colorName?: string`, `colorSlug?: string`, `textilePattern?: TextilePattern` on each color entry.
  - Extend `ArtworkPackageDto`: add optional `opaqueBackgroundWarning?: boolean`.
  - Add `UpdateStudioBlankCalibrationRequest`, `PreviewStudioBlankRequest`, `PreviewStudioBlankResponseDto` (`{ previewBase64, mimeType, widthPx, heightPx, resolvedTier, warning? }`), `BlankFamilyReadinessInputDto`, `BlankFamilyReadinessRequest`, `BlankFamilyReadinessItemDto`, `BlankFamilyReadinessResponseDto` (plus AJV validators in `scripts/codegen.mjs`).

### 3.2 OpenAPI (`contracts/openapi/creative-studio.yaml` v0.3.0)
- **Modify `GET /v1/studio-bases`:** Support optional query filters `?category=`, `?blankFamilyKey=`, `?view=`, `?textilePattern=`, returning both calibrated DB bases and baseline SVG fallbacks (or filtered calibrated rows).
- **Add:**
  - `POST /v1/studio-bases` (`operator`+, `multipart/form-data` with `file`, `category`, `view`, `title`, `blankFamilyKey`, `textilePattern`, `tintMode`, optional `colorSlug`, optional `printZone` JSON, `Idempotency-Key` header -> `201 Created` / `200` replay / `409` conflict / `422 INVALID_BLANK_BACKGROUND`)
  - `GET /v1/studio-bases/{id}` (`viewer`+)
  - `GET /v1/studio-bases/{id}/image` (`viewer`+, optional `?layer=base|mask|lighting` -> streams PNG binary with `ETag`)
  - `PATCH /v1/studio-bases/{id}/calibration` (`operator`+, updates `printZone` and/or `geometryCalibration` -> `200 StudioBlankBaseDto`)
  - `POST /v1/studio-bases/{id}/preview` (`operator`+, `PreviewStudioBlankRequest` -> renders live `colorHex` + optional sample/artwork composite preview without persisting a `MockupAsset`)
  - `DELETE /v1/studio-bases/{id}` (`admin` only -> `204`)
  - `POST /v1/studio-bases/readiness` (`viewer`+, `BlankFamilyReadinessRequest` -> computes `BlankReadinessStatus`, calibrated views/patterns, and per-colorway warnings in one batch call for `/raw-products` and `/offers/[id]`)

### 3.3 AsyncAPI (`contracts/asyncapi/events.yaml`)
- **Add:** `creative.studio-blank-base.calibrated` (`StudioBlankBaseCalibrated` carrying `studioBlankBaseId`, `blankFamilyKey`, `category`, `view`, `textilePattern`, `tintMode`, `calibrationVersion`, `occurredAt`).

### 3.4 Temporal (`packages/temporal-contracts/src/index.ts` & `services/workflows/`)
- Extend `MockupRenderColorInput` with optional `colorName?: string`, `colorSlug?: string`, `textilePattern?: TextilePattern`.
- Extend `MockupRenderWorkflowInput` with optional `blankFamilyKey?: string`.
- Extend `CreativeStudioActivities.renderStudioComposite` and `generateAiLifestyleScene` inputs with optional `blankFamilyKey?: string`, `colorName?: string`, `colorSlug?: string`, `textilePattern?: TextilePattern`.

### 3.5 Database Schema (`services/creative-studio/drizzle/0001_studio_blank_bases.sql`)
- Create `creative.studio_blank_bases`:
  - `id` (`text` PK), `blank_family_key` (`text` nullable), `category` (`text` NOT NULL), `view` (`text` NOT NULL), `title` (`text` NOT NULL), `textile_pattern` (`text` NOT NULL), `color_slug` (`text` nullable), `tint_mode` (`text` NOT NULL), `content_hash` (`text` NOT NULL), `asset_pack_keys` (`jsonb` NOT NULL), `geometry_calibration` (`jsonb` NOT NULL), `print_zone` (`jsonb` NOT NULL), `output_size_px` (`integer` NOT NULL), `calibration_version` (`integer` NOT NULL DEFAULT 1), `is_active` (`integer` NOT NULL DEFAULT 1), `idempotency_key` (`text` nullable unique), `request_hash` (`text` nullable), `created_by` (`text` NOT NULL), `created_at` (`timestamptz`), `updated_at` (`timestamptz`).
  - Partial/composite lookup index on `(blank_family_key, view, textile_pattern, color_slug)` where `is_active = 1`.

---

## 4. Edge Cases, Failure Modes & Provider Safety

1. **Idempotency (`INV-SAFE-02`):**
   - `POST /v1/studio-bases` honors `Idempotency-Key` + SHA-256 `request_hash` (covering uploaded bytes + metadata): matching replay returns `200` with existing `StudioBlankBaseDto`; mismatched payload returns `409 IDEMPOTENCY_KEY_CONFLICT`.
   - `BlankAssetPack` blobs in MinIO/S3 use immutable `blanks/${contentHash}/...` keys (`putObjectIfAbsent`).
2. **Non-Uniform / Busy Blank Photo Upload:**
   - If corner/border luminance checks indicate a cluttered/dark photo without alpha transparency, reject early with `422 INVALID_BLANK_BACKGROUND` and clear remediation guidance ("Upload a studio photo on pure white `#FFFFFF` or a transparent PNG").
3. **Missing Exact Photo for `PATTERNED` Colorways (`camo`, `tie-dye`, `raglan`):**
   - `POST /v1/studio-bases/readiness` flags missing `PATTERNED` colorways explicitly (`missingPatternColorSlugs[]`), surfacing a one-click `"Upload Exact Photo"` action or `"Exclude Colorway"` option on `/offers/[id]` so operators never unknowingly publish a solid-colored mockup for a camo SKU.
   - If a render job still submits an uncalibrated `PATTERNED` colorway, Tier 3 SVG fallback (or explicit fallback warning in item metadata) runs deterministically without crashing the workflow.
4. **>10 MB Blank Photo Uploads via Next.js BFF:**
   - Blank base uploads go through `/api/creative/studio-bases` (covered by the existing `/api/*` `middleware.ts` exclusion and `30mb` `proxyClientMaxBodySize` from Spec 005).
5. **LRU Cache Coherency on Recalibration:**
   - `SharpMockupCompositorAdapter` caches decoded typed-array buffers keyed by `${studioBase.id}:${studioBase.calibrationVersion ?? 0}`; any `PATCH /v1/studio-bases/{id}/calibration` increments `calibrationVersion` so subsequent renders immediately reflect updated geometry or print-zone bounds.
6. **Dual-Reference Gemini AI Safety (`INV-SAFE-01` & `PARTIAL_SUCCESS`):**
   - **`PROVIDER_MODE=mock`:** Executes real local `sharp` raw-buffer warp/recolor compositing and invokes deterministic local dual-reference `GeminiMockupAdapter` mock output (zero outbound calls).
   - **`PROVIDER_MODE=sandbox|live`:** Requires `GEMINI_API_KEY`; sends `[prompt(colorName, textilePattern, scenePreset), studioCompositeImage, originalArtworkImage]`. Any Gemini failure still preserves all rendered `STUDIO_2D` assets and marks the job `PARTIAL_SUCCESS`.

---

## 5. Acceptance Criteria (Given / When / Then)

- **AC-01 (Contracts & Codegen Sync):** `contracts/jsonschema/domain-primitives.json`, `contracts/openapi/creative-studio.yaml`, `contracts/asyncapi/events.yaml`, and `packages/temporal-contracts/src/index.ts` compile cleanly; `pnpm contracts:lint` and `pnpm contracts:check` pass with zero drift.
- **AC-02 (Blank Photo Upload & Auto-Calibration):** Given an authenticated `operator` uploading a `1000×1000` studio blank PNG/JPEG on `#FFFFFF` with `blankFamilyKey`, `category: 't-shirt'`, `view: 'front'`, and `textilePattern: 'HEATHER'`, `POST /v1/studio-bases` stores the 4 `BlankAssetPack` PNGs in MinIO/S3 (`blanks/${contentHash}/...`), computes torso contour (`centerXSlope`, `widthSlope`), persists the row in `creative.studio_blank_bases`, and returns `201` (with `200` replay / `409` conflict on `Idempotency-Key`). Non-white busy images fail with `422 INVALID_BLANK_BACKGROUND`.
- **AC-03 (3-Tier Textile Resolution & Pattern Inference):** Given calibrated bases for `SOLID` (`RECOLOR`), `HEATHER` (`RECOLOR`), and `camo` (`PATTERNED` + `NONE`), resolving `'Black'` selects `SOLID` (`RECOLOR`), resolving `'Heather Grey'` selects `HEATHER` (`RECOLOR`), resolving `'Woodland Camo'` selects the exact `camo` base (`NONE`), and resolving an uncalibrated `'hoodie'` falls back to Tier 3 (`SVG`).
- **AC-04 (Pure-TS `sharp` Warp, Wrinkle & Substrate DTG Rendering):** Given a calibrated `StudioBlankBase` and a `3600×4800` artwork PNG, `SharpMockupCompositorAdapter.renderStudioComposite` executes pure TypeScript raw-buffer warping + wrinkle displacement + luminance-preserving recoloring (when `tintMode === 'RECOLOR'`) and outputs a `1000×1000` / `1200×1200` WebP distinct across light (`#F4F3EF`) vs. dark (`#25282A`) colorways without Python subprocesses.
- **AC-05 (Live Calibration & Swatch Preview):** Given `PATCH /v1/studio-bases/{id}/calibration` updating `printZone`, `calibrationVersion` increments; calling `POST /v1/studio-bases/{id}/preview` with `{ colorHex: '#25282A', artworkPackageId? }` returns a rendered preview image without persisting a `MockupAsset`.
- **AC-06 (Opaque-Box DTG Preflight Warning):** Uploading an artwork PNG for DTG apparel with `>95%` fully opaque pixels succeeds with `opaqueBackgroundWarning: true` so the Dashboard can alert the operator.
- **AC-07 (Dual-Reference `GeminiMockupAdapter`):** `generateLifestyleScene` passes both `studioCompositeBytes` and `artworkBytes` plus `colorName` and `textilePattern` in `sandbox`/`live` (`@google/genai`) and produces a deterministic `AI_LIFESTYLE` WebP with zero network calls in `PROVIDER_MODE=mock`.
- **AC-08 (Temporal Workflow Propagation):** `mockupRenderWorkflow` passes `blankFamilyKey`, `colorName`, `colorSlug`, and `textilePattern` to `CreativeStudioActivities` and passes `@temporalio/testing` determinism tests.
- **AC-09 (Dashboard Slow Loop — `/raw-products` & `/studio/blanks`):** `/raw-products` displays `BlankReadinessStatus` badges (`Photoreal Ready` / `Partial` / `SVG Fallback`) per family via `POST /v1/studio-bases/readiness`; `/studio/blanks` lets operators upload front/back blank bases, adjust the print-zone box visually, and inspect live swatch previews across sample colors.
- **AC-10 (Dashboard Fast Loop — `/offers/[id]` & `/bundles/[id]`):** Offer/Bundle Studio displays per-colorway resolved textile tier, warns inline with an `"Upload Exact Photo"` / `"Exclude"` action if a `PATTERNED` colorway has no exact photo, renders `$0` `STUDIO_2D` packshots for all selected colorways, and allows selecting 1–2 hero colorways for `AI_LIFESTYLE` generation.
- **AC-11 (RBAC & Clean Architecture Enforcement):** `viewer` receives `403` on blank upload/calibration/preview/delete; `operator` receives `403` on `DELETE /v1/studio-bases/{id}` (`admin` succeeds); `pnpm arch:check` and `tests/architecture/architecture.test.ts` pass with `sharp` and `@google/genai` confined to `infrastructure/adapters/`.
- **AC-12 (Full Verification & E2E):** Playwright E2E covering blank calibration, readiness badge, offer textile warning, and hybrid mockup generation passes against `PROVIDER_MODE=mock` services, and `pnpm verify` exits `0`.

---

## 6. Beads Decomposition Checklist

- [x] Spec approved and linked to Beads Epic (`cilqe-ql5` — `specs/features/006-photoreal-blank-assets-and-dual-ref-mockups/spec.md`)
- [x] Bead 1 (`cilqe-ql5.1`, `006-B1`, Contracts & Temporal): Extend `contracts/jsonschema/`, `contracts/openapi/creative-studio.yaml`, `contracts/asyncapi/events.yaml`, `packages/temporal-contracts/`, and run `pnpm contracts:codegen`
- [x] Bead 2 (`cilqe-ql5.2`, `006-B2`, `creative-studio` Blank Asset Domain & API): Add `creative.studio_blank_bases` schema/migration, `TextilePattern` inference, 3-tier resolver, auto-calibration processor, MinIO `BlankAssetPack` storage, readiness & calibration HTTP routes (blocked by `cilqe-ql5.1`)
- [x] Bead 3 (`cilqe-ql5.3`, `006-B3`, `creative-studio` Compositor & Dual-Ref AI): Implement pure-TS `sharp` warp/wrinkle/recolor compositor + LRU cache and dual-reference `GeminiMockupAdapter` (blocked by `cilqe-ql5.1`, `cilqe-ql5.2`)
- [x] Bead 4 (`cilqe-ql5.4`, `006-B4`, `services/workflows`): Propagate `blankFamilyKey`, `colorName`, `colorSlug`, and `textilePattern` in `mockupRenderWorkflow` + determinism tests (blocked by `cilqe-ql5.1`)
- [x] Bead 5 (`cilqe-ql5.5`, `006-B5`, `apps/dashboard` Two-Loop UX & E2E): Add `/studio/blanks` calibration & preview workbench, `/raw-products` readiness badges, `/offers/[id]` & `/bundles/[id]` colorway textile resolution & hero AI selector + Playwright E2E (blocked by `cilqe-ql5.2`, `cilqe-ql5.3`, `cilqe-ql5.4`)
- [x] Bead 6 (`cilqe-ql5.6`, `006-B6`, QA & Verification): Run `qa-verify` (`AC-01..AC-12` traceability, `pnpm verify`, and Docker Compose smoke test) (blocked by `cilqe-ql5.5`)

---

## 7. Image Generation Quality & Pipeline Refinements (v2)

1. **Mask-Aware Normalized-Convolution Frequency Separation & Standardized `1200×1200` Canvas:**
   - Replace unmasked Gaussian blurs in `SharpBlankCalibratorAdapter` with mask-aware normalized convolution (`blur(lum * maskNorm) / blur(maskNorm)`) across 4 explicit bands (`macroShade`, `fold`, `detail`, `fineGrain`), preventing exterior `#FFFFFF` studio pixels from bleeding into interior lighting/displacement maps and creating edge rim halos.
   - Standardize calibrated blank canvas size to `OUTPUT_SIZE_PX = 1200` (matching SVG fallback and Guided AI outputs). Existing `calibrationVersion < 2` DB rows (`1000×1000`) remain backwards-compatible: `SharpMockupCompositorAdapter.loadAssetPack` recomputes clean mask-aware maps on cache miss, clamps `widthSlope` to `[-0.03, 0.02]` to eliminate trapezoidal flare, and caps `wrinkleScalePx` at `2.0`.
   - New uploads record `calibrationVersion: 2`.

2. **Linear-Light + Neutral-Specular Textile Recoloring & Cross-Pattern De-Heathering:**
   - Perform textile shading in linear RGB (IEC 61966-2-1) using `2.2`-gamma linear irradiance (`relL^2.2`) plus a small neutral softbox specular lift, preserving collar occlusion and avoiding synthetic neon channel clipping.
   - Apply soft near-white diffuse albedo compression (`maxChan > 0.82`) so `#FFFFFF` garments retain highlight headroom and visible collar ribbing/folds.
   - Tier 2 (`RECOLOR`) falls back across non-`PATTERNED` finishes (`exactPattern` -> `SOLID` -> any active `RECOLOR` base; `PATTERNED` remains strictly guarded against silent fallback). When rendering `SOLID` from a `HEATHER` base, high-frequency heather yarn slub is suppressed while preserving fold shading and collar/shoulder seams (`|detailL - foldL|` threshold `1.5`), while `HEATHER` colorways (`ash`, `sport-grey`, etc.) preserve full marled heather texture.
   - Studio composites render onto a neutral studio backdrop (`#ECEFF3`) so white garments (`#FFFFFF`) maintain crisp silhouette separation while `base.png` remains `#FFFFFF`-flattened.

3. **Physically Continuous DTG Ink Model, Subpixel Anti-Aliased Edges, `1×` Lanczos3 Resampling & `PrintProfile` Aspect-Ratio Fitting:**
   - Replace the discontinuous `targetLum < 0.28` ink cliff with a continuous linear-light DTG ink model using a neutral matte black ink floor (`~18` sRGB) and shared softbox specular/fold modulation so black ink stays neutral on dark garments (e.g., Navy) and exhibits natural garment fold shading on light/midtone tees.
   - Resample artwork once with `lanczos3` at `1×` print-zone pixel resolution and a `2px` transparent border pad so displaced border coordinates anti-alias smoothly without hard-clip stairsteps or whisker aliasing.
   - Fit `PrintProfile` physical dimensions (`widthInches × heightInches`) proportionally inside `studioBase.printZone` (centered horizontally, top-anchored).

4. **Unified Mock-Mode Guided Reference Photo Rendering:**
   - `GeminiMockupAdapter.generateGuidedMockScene` (`PROVIDER_MODE=mock`) shares the same mask-aware normalized-convolution recoloring and DTG ink helper and omits the baked-in `GUIDED AI` debug banner pill from `STUDIO_2D` mock outputs.

5. **36-Colorway Batch Limit & Latest-Job Mockup Filtering:**
   - Raise `CreateMockupRenderJobRequest.colors.maxItems` from `12` to `36` in `contracts/jsonschema/domain-primitives.json`.
   - Add optional `jobId` and `latestOnly` query parameters to `GET /v1/mockups` (`contracts/openapi/creative-studio.yaml`) so Offer Studio displays the latest render batch by default instead of stacking historical SVG/v1 renders, while preserving backwards compatibility when `latestOnly` is omitted.

6. **Gelato Apparel Dimension Filtering & Template Print-Zone Enrichment:**
   - `resolveDynamicPrintProfiles` separates `Garmenthalfchest`, `Garmentlength`, `Height`, and `Length`, ignoring folded packaging thicknesses (`< 4 in`, such as `Length: 5 mm` / `Thickness: 5 mm`) for apparel/totes so front/back chest profiles derive accurate portrait dimensions.
   - Offer Studio enriches resolved profiles with calibrated `initialTemplate.printZones` dimensions (`widthInches × heightInches`) when present so artwork renders at full template chest scale.

---

## 8. Image Generation Quality & Pattern Fidelity Refinements (v3)

1. **`2000×2000` Studio Canvas & Automatic Legacy Blank Upscaling:**
   - Standardize calibrated blank asset packs and photoreal studio renders at `OUTPUT_SIZE_PX = 2000` (`calibrationVersion: 3`), delivering 4× artwork pixel area over `1000×1000` legacy blanks so fine details (whiskers, thin typography, fur) remain crisp.
   - Legacy `1000×1000` and `1200×1200` DB rows are automatically upscaled on LRU cache miss via `lanczos3` with proportional `printZone`, `geometryCalibration`, and offset coordinate scaling (`scaleFactor = 2000 / sourceWidth`).
   - Full-precision `Float32Array` guided maps are always computed on LRU cache miss rather than gating on `calibrationVersion < 2`, decoupling map fidelity from `PATCH` edit counters.

2. **O(N) Mask-Normalized Guided Filter & Multi-Angle Dark-Ridge Seam Recovery (v3.1):**
   - Replace the `|detailL - foldL| > 1.5` de-heathering threshold and axis-aligned `0°/90°` 1D filters with an O(N) integral-image mask-normalized Guided Filter (`rSmooth = 18`, `eps = 200`, soft fold deadzone `0.8`) plus an 8-angle (`0°..157.5°` in `22.5°` steps) anisotropic dark-ridge seam detector (`computeMultiAngleDarkSeams`).
   - Rendering `SOLID` colorways from a `HEATHER` base eliminates blotching while preserving natural drape folds, curved collar binding, inner neck tape, curved armholes, and 45°/135° sleeve cuff hems continuously alongside a tileable combed-cotton jersey micro-knit (`COTTON_JERSEY_TILE`); rendering `SOLID` from a clean `SOLID` base preserves native high-frequency detail (`0.88 * rawFine`).
   - Compute wrinkle displacement `(dispXBuf, dispYBuf)` from the guided-smoothed fold surface with a noise-floor deadzone so straight print borders never wobble across flat chest fabric.

3. **Full Pattern Engine & Two-Lobe Cloth Reflectance:**
   - Support deterministic `HEATHER` marled yarn synthesis when rendering `HEATHER` colorways from a `SOLID` blank, `GARMENT_DYED` seam patina/matte response, and two-lobe linear-RGB diffuse + neutral softbox sheen reflectance so saturated/dark hues (Red, Royal Blue, Slate, Maroon) retain visible collar ribbing and fold depth without channel clipping.

4. **2× RGSS Supersampled Artwork Warping, Linear-RGB Compositing & 4:4:4/Smart-Subsampled WebP:**
   - Resample artwork once with `lanczos3` to `2×` print-zone dimensions (`2×` padded buffer) and evaluate 4-tap Rotated-Grid Super-Sampling (RGSS) premultiplied bilinear taps per output pixel.
   - Blend both `RECOLOR` and `NONE` garment silhouettes onto `#ECEFF3` and composite DTG ink in linear RGB (zero gamma edge fringes or `#FFFFFF` box artifacts on `NONE` photos), encoding final studio mockups with `.webp({ quality: 95, smartSubsample: true, effort: 5 })`.
