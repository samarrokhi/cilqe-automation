# Feature Spec 009: Patterned Colorways, Swatch-Guided AI & Pattern-Safe 2D Compositing

- **Status:** Implemented
- **Owner:** Creative / Merchandising / Platform
- **Affected Bounded Contexts:** `creative-studio`, `workflows`, `dashboard`
- **Related ADRs:** [0010-patterned-colorway-swatches-and-pattern-safe-compositing](../../architecture/0010-patterned-colorway-swatches-and-pattern-safe-compositing.md), [0009-guided-multimodal-ai-mockups](../../architecture/0009-guided-multimodal-ai-mockups.md), [0007-photoreal-blank-asset-packs-and-dual-ref-lifestyle](../../architecture/0007-photoreal-blank-asset-packs-and-dual-ref-lifestyle.md)
- **Auth Dependency:** [002-dashboard-auth](../002-dashboard-auth/spec.md) (`@cilqe/auth` JWT identity & RBAC)
- **Beads Epic:** `cilqe-42y` (`cilqe-42y.1` – `cilqe-42y.6`)

---

## 1. Problem & Goal

Specs 006–008 enabled 2D studio compositing and Gemini Multimodal (`gemini-nano-banana-2.1`) guided mockups across standard `SOLID`, `HEATHER`, and `GARMENT_DYED` colorways, but patterned and multi-color apparel (`camo`, `tie-dye`, `stripes`, `raglan`, `ringer`, `crystal wash`, `color-block`) suffers from four quality and workflow defects:

1. **Contradictory Single-Hex Prompts on Guided AI:** `ProductReferencePhoto` lacks `colorSlug`, `textilePattern`, and `photoRole`. Even when an operator uploads an exact camo/tie-dye photo or needs a swatch-transferred render, `GeminiMockupAdapter` attaches a `128×128` solid hex swatch (often fallback `#475569`) and prompts Gemini to recolor the garment to that hex.
2. **Frontend/Backend Pattern Classification Drift & Missed Multi-Color Cuts:** `studio-blank-base.ts` and `wizard-helpers.ts` diverge (`sport-grey` vs. `Sports Grey`) and ignore `familyName` or two-tone slash names (`"White / Black"`, `"Heather Grey / Navy"` on raglans/ringers).
3. **2D Compositor Mask Holes & Albedo-Driven Artwork Warping:** `SharpBlankCalibratorAdapter` uses per-pixel white thresholding (creating transparent holes inside white stripes/tie-dye/raglan torsos), and `SharpMockupCompositorAdapter` computes wrinkle displacement from pattern luminance instead of clean garment folds while hardcoding `effectiveSubstrateLum = 0.2`.
4. **`1K` Guided Output & Workflow Hex Key Collisions:** Gemini requests omit `image_size: '2K'` (upscaling `1024×1024` to `1200×1200`), and `mockupRenderWorkflow` keys `studioByColorHex` solely by `colorHex`, causing multiple patterned colors sharing `#475569` to collide.

### Goal
1. **Canonical Pattern Taxonomy & Shared Classification (`@cilqe/domain-primitives`):**
   - Introduce `PatternSubtype` (`'CONTRAST_TRIM' | 'ALLOVER_REPEAT' | 'ORGANIC_DYE'`) and `ColorwayContrastSpec` (`bodyHex`, `accentHex`, `accentZone`) without breaking `TextilePattern`.
   - Centralize `classifyTextileAppearance`, `parseContrastColorway`, and `inferTextilePattern` in `@cilqe/domain-primitives/textile-pattern`.
2. **Role- & Colorway-Aware Reference Photos + Stage-1 Blank Synthesis (`services/creative-studio`):**
   - Extend `ProductReferencePhoto` with `photoRole` (`'PRODUCT_BASE' | 'COLORWAY_EXACT' | 'PATTERN_SWATCH'`), `colorSlug`, `textilePattern`, and `patternSubtype`.
   - Resolve references deterministically per `(view, colorSlug)` (`EXACT_PHOTO` → `SWATCH_TRANSFER` → `CONTRAST_SPLIT` → `SOLID_RECOLOR` → `ORIGINAL`).
   - Add `POST /v1/reference-photos/synthesize` so operators can generate and cache a clean `2000×2000` `COLORWAY_EXACT` blank once from a base photo + swatch or contrast spec.
3. **`2K` Swatch-Guided Gemini Adapter & Pattern-Safe 2D Compositor (`services/creative-studio`):**
   - Upgrade `GeminiMockupAdapter` to request native `2K` (`response_format`), preserve `EXACT_PHOTO` colors verbatim (no hex swatch), transfer `PATTERN_SWATCH` textures, use `256×128` split swatches for `CONTRAST_SPLIT`, and support optional `HERO_PRO` (`gemini-3-pro-image`).
   - Upgrade `sharp` adapters with exterior BFS flood-fill masking (`extractExteriorWhiteMask`), borrowed clean fold/displacement maps (`lightingSourceBase`), local variance-aware DTG white-underbase ink shading, and seamless tile warping (`renderTiledPatternCanvasLinear`).
4. **Collision-Free Workflows & Specialty Colorway UX (`services/workflows` & `apps/dashboard`):**
   - Key workflow lookups by `colorSlug || colorHex` and propagate `patternSubtype` and `contrastSpec`.
   - Surface a **Specialty & Patterned Colors** panel in Wizard Step 4 (Exact Photo upload, Swatch upload, Generate Patterned Blank) and split-color/swatch chips in Step 4, Offers, and Bundles.

### Explicit Non-Goals
- 3D UV-unwrapped garment mesh simulation or external PSD SaaS integrations.
- Automatic web scraping of supplier blank photos or swatches from external storefronts.
- Stage 3 Shopify Admin GraphQL publishing or Gelato Orders API v4 submission.

---

## 2. Ubiquitous Language & Domain Rules

All terms follow [glossary.md](../../domain/glossary.md) and invariants in [invariants.md](../../domain/invariants.md).

- **`PatternSubtype`:** `'CONTRAST_TRIM' | 'ALLOVER_REPEAT' | 'ORGANIC_DYE'`
- **`ReferencePhotoRole`:** `'PRODUCT_BASE' | 'COLORWAY_EXACT' | 'PATTERN_SWATCH'`
- **`GuidedOutputQuality`:** `'STANDARD_2K' | 'HERO_PRO'`
- **`ColorwayContrastSpec`:** `{ bodyHex, accentHex, accentZone: 'sleeves' | 'collar_cuffs' | 'hood_pocket' | 'panels' }`

### Domain Rules & Invariants
1. **Canonical Pattern & Contrast Inference:**
   - Rigid categories (`mug`, `poster`, `phone-case`) always resolve to `'RIGID'` with `patternSubtype: null`.
   - Two-tone slash/plus colorways (`"White / Black"`) paired with raglan/ringer/color-block keywords or contrast cuts resolve to `textilePattern: 'PATTERNED'`, `patternSubtype: 'CONTRAST_TRIM'`, and a populated `ColorwayContrastSpec`.
   - `garment-dyed` / `pigment` / `vintage wash` remains `'GARMENT_DYED'` (backwards-compatible with Spec 006); `tie-dye`, `crystal wash`, `shibori`, `ombre`, `dip-dye`, `marbled`, `acid wash`, `splatter` resolve to `'PATTERNED'` + `'ORGANIC_DYE'`; `camo`, `stripe`, `plaid`, `leopard`, `floral`, `polka` resolve to `'PATTERNED'` + `'ALLOVER_REPEAT'`.
2. **Colorway Reference Isolation & Resolution:**
   - Uploading a `COLORWAY_EXACT` or `PATTERN_SWATCH` photo REQUIRES a non-empty `colorSlug` (`400 COLOR_SLUG_REQUIRED`).
   - `resolveGuidedReferencePhotos` MUST NOT pass `PATTERN_SWATCH` images as base garment photos and MUST NOT mix mismatched `COLORWAY_EXACT` photos when resolving another colorway.
   - When `mode === 'EXACT_PHOTO'`, `skipRecolor` MUST be `true` and `GeminiMockupAdapter` MUST omit any solid single-hex swatch PNG and instruct the model to preserve the reference pattern verbatim.
3. **Exterior Flood-Fill Masking & Borrowed Clean Folds:**
   - White-background segmentation MUST seed from image borders so interior `#FFFFFF` stripes, tie-dye patches, and white raglan torsos retain `alpha = 255`.
   - When rendering a `PATTERNED` (`tintMode: 'NONE'`) base in 2D compositing alongside an active `SOLID` sibling for `(blankFamilyKey, view)`, `SharpMockupCompositorAdapter` borrows clean fold/displacement maps from the `SOLID` sibling; without one, wrinkle displacement is damped (`<= 0.75 * sf`) and high-variance zones trigger opaque white-underbase DTG ink shading.
4. **Idempotency & Content-Addressed Storage (`INV-CREATIVE-01`, `INV-SAFE-02`):**
   - `POST /v1/reference-photos/synthesize` honors `Idempotency-Key` + SHA-256 `request_hash` (`201` created, `200` replay, `409 IDEMPOTENCY_KEY_CONFLICT`) and stores output bytes immutably under `reference-photos/${contentHash}.webp`.
5. **Provider Safety & RBAC (`INV-SAFE-01`, `INV-AUTH-01`):**
   - `PROVIDER_MODE=mock` performs deterministic local `sharp` compositing, exterior flood-fill masking, linear-RGB swatch tiling, and offline blank synthesis with zero outbound network calls (`engine: 'GEMINI_MOCK'`).
   - `POST /v1/reference-photos/synthesize` requires `operator` or `admin` role (`viewer` receives `403`).

---

## 3. Contract & Schema Changes

- **JSON Schema (`contracts/jsonschema/domain-primitives.json`) + `scripts/codegen.mjs`:**
  - Add `PatternSubtype`, `ReferencePhotoRole`, `GuidedOutputQuality`, `ColorwayContrastSpecDto`, `SynthesizePatternedBlankRequest` (with AJV validator), `SynthesizePatternedBlankResponseDto`.
  - Extend `ProductReferencePhotoDto`, `GenerateGuidedMockupPreviewRequest`, and `CreateMockupRenderJobColorDto` with optional pattern/role fields.
- **OpenAPI (`contracts/openapi/creative-studio.yaml` v0.6.0):**
  - Extend `GET /v1/reference-photos` (`?colorSlug=`, `?photoRole=`), `POST /v1/reference-photos` (multipart fields `colorSlug`, `textilePattern`, `patternSubtype`, `photoRole`), and `POST /v1/mockups/guided-preview`.
  - Add `POST /v1/reference-photos/synthesize`.
- **Temporal (`packages/temporal-contracts/src/index.ts`):**
  - Add `PatternSubtype` and `ColorwayContrastSpec`; extend `MockupRenderColorInput`, `renderStudioComposite`, and `generateAiLifestyleScene` (`colorSlug`, `patternSubtype`, `contrastSpec`).
- **Database Migration (`services/creative-studio/drizzle/0004_reference_photo_pattern_roles.sql`):**
  - Alter `creative.product_reference_photos`: add `color_slug` (nullable text), `textile_pattern` (nullable text), `pattern_subtype` (nullable text), `photo_role` (`text NOT NULL DEFAULT 'PRODUCT_BASE'`), plus lookup index `(blank_family_key, view, color_slug, photo_role)`.

---

## 4. Edge Cases, Failure Modes & Provider Safety

1. **Backwards Compatibility for Existing `ProductReferencePhoto` Records:** Legacy rows without `photoRole` or `colorSlug` default cleanly to `photoRole: 'PRODUCT_BASE'` and `null` pattern metadata.
2. **Gemini Multimodal Input Cap:** `GeminiMockupAdapter.generateGuidedMockup` caps base photos (`<= 4`) + pattern swatch (`<= 1`) + print guides (`<= 4`) + artwork (`1`) = `<= 10` items, staying safely below `gemini-nano-banana-2.1`'s 14-reference limit.
3. **Patterned Colorways Sharing Fallback Hex (`#475569`):** `mockupRenderWorkflow` indexes `studioByColorKey` by `colorSlug || colorHex` so distinct patterned variants (`woodland-camo`, `spiral-tie-dye`) never collide.
4. **`PROVIDER_MODE=sandbox|live` `GEMINI_API_KEY` Guard:** Calls without `GEMINI_API_KEY` fail explicitly with `422` without mutating persisted state.

---

## 5. Acceptance Criteria (Given / When / Then)

- **AC-01 (Contracts & Codegen Sync):** `pnpm contracts:lint` and `pnpm contracts:check` pass with zero drift after regenerating `@cilqe/generated-types`.
- **AC-02 (Unified Pattern & Contrast Classification):** `classifyTextileAppearance` classifies `Sports Grey` as `HEATHER`, `Garment-Dyed Sage` as `GARMENT_DYED`, `White / Black` (`Baseball Raglan`) as `PATTERNED` + `CONTRAST_TRIM` (`sleeves`), `Woodland Camo` as `PATTERNED` + `ALLOVER_REPEAT`, and `Spiral Tie-Dye` as `PATTERNED` + `ORGANIC_DYE`, shared between backend and frontend.
- **AC-03 (Role & Colorway Reference Photo API):** `POST /v1/reference-photos` accepts `photoRole`, `colorSlug`, `textilePattern`, and `patternSubtype`, rejects `PATTERN_SWATCH` / `COLORWAY_EXACT` without `colorSlug` (`400 COLOR_SLUG_REQUIRED`), and `GET /v1/reference-photos?colorSlug=&photoRole=` filters accurately.
- **AC-04 (Colorway Reference Resolution Priority):** `resolveGuidedReferencePhotos` selects `EXACT_PHOTO` (`skipRecolor: true`) over `SWATCH_TRANSFER` over `CONTRAST_SPLIT` over `SOLID_RECOLOR`, never leaking `PATTERN_SWATCH` images into base photos.
- **AC-05 (Stage-1 Patterned Blank Synthesis):** `POST /v1/reference-photos/synthesize` synthesizes and persists a `COLORWAY_EXACT` `ProductReferencePhoto` with `Idempotency-Key` (`201` / `200` replay / `409` conflict), enforces `operator`+ RBAC (`403` for `viewer`), and runs offline in `PROVIDER_MODE=mock`.
- **AC-06 (Gemini `2K` & Mode-Specific Prompting):** `GeminiMockupAdapter` requests `response_format: { type: 'image', aspect_ratio: '1:1', image_size: '2K' }`, normalizes to `2000×2000`, omits solid hex swatches on `EXACT_PHOTO`, attaches the swatch on `SWATCH_TRANSFER`, and attaches a `256×128` split swatch on `CONTRAST_SPLIT`.
- **AC-07 (Exterior Flood-Fill Masking):** `extractExteriorWhiteMask` keeps interior `#FFFFFF` pixels on white-striped/tie-dye/raglan blanks at `alpha === 255` while masking exterior studio borders to `0`.
- **AC-08 (Borrowed Clean Folds & Pattern-Aware DTG Ink):** `SharpMockupCompositorAdapter` borrows `SOLID` sibling fold/displacement maps when `lightingSourceBase` is provided, damps wrinkle displacement on standalone `PATTERNED` bases, and simulates opaque white underbase over high-variance patterns.
- **AC-09 (Seamless Swatch Tiling in Linear RGB):** `renderTiledPatternCanvasLinear` wraps a repeating fabric swatch across garment displacement fields and shades it with clean fold irradiance and sheen.
- **AC-10 (Collision-Free Temporal Workflows):** `mockupRenderWorkflow` keeps distinct `colorSlug` entries separate even when `colorHex` matches, and `creative-render.activities.ts` resolves colorway-specific reference photos/swatches and `lightingSourceBase`.
- **AC-11 (Dashboard Specialty Patterned UX):** Wizard Step 4 displays the **Specialty & Patterned Colors** strip (`Exact Photo`, `Upload Swatch`, `Generate Patterned Blank`), split-color/swatch chips, and propagates `colorSlug`, `patternSubtype`, and `contrastSpec` across Step 4, Offers, and Bundles.
- **AC-12 (Architecture & Full Verification Gate):** `pnpm arch:check`, unit/adapter/server/workflow tests, and `pnpm verify` all exit `0`.

---

## 6. Beads Decomposition Checklist

- [x] Spec approved and linked to Beads Epic (`specs/features/009-patterned-colorways-and-swatch-guided-mockups/spec.md`)
- [x] Bead 1 (`009-B1`): Contracts, codegen, `@cilqe/domain-primitives/textile-pattern`, and `@cilqe/temporal-contracts`
- [x] Bead 2 (`009-B2`): `creative-studio` DB migration `0004`, colorway reference resolver, upload metadata, and `POST /v1/reference-photos/synthesize` (blocked by `009-B1`)
- [x] Bead 3 (`009-B3`): `GeminiMockupAdapter` `2K` output, swatch/contrast/exact prompting, and offline mock synthesis (blocked by `009-B1`)
- [x] Bead 4 (`009-B4`): `extractExteriorWhiteMask`, borrowed clean fold maps, pattern-aware DTG ink, and `renderTiledPatternCanvasLinear` (blocked by `009-B1`)
- [x] Bead 5 (`009-B5`): `services/workflows` collision fix + `apps/dashboard` Step 4 Specialty Patterned Colors UX & Offer/Bundle wiring (blocked by `009-B2`, `009-B3`, `009-B4`)
- [x] Bead 6 (`009-B6`): Unit, adapter, HTTP, workflow, and E2E verification + `pnpm verify` (blocked by `009-B5`)
