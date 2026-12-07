# ADR 0007: Photoreal Blank Asset Packs, Textile-Aware Compositing & Dual-Reference Lifestyle Mockups

- **Status:** Accepted
- **Date:** 2026-12-04
- **Related Spec:** [006-photoreal-blank-assets-and-dual-ref-mockups](../features/006-photoreal-blank-assets-and-dual-ref-mockups/spec.md)
- **Extends:** [ADR 0006: Template-Less Creative Studio, Hybrid Mockup Generation & Retail Pricing Guardrails](./0006-template-less-creative-studio-and-retail-pricing.md)

## Context

[ADR 0006](./0006-template-less-creative-studio-and-retail-pricing.md) established an API-only, template-less creative pipeline inside `services/creative-studio`, decoupling Shopify merchandising and Gelato Orders v4 fulfillment from Gelato's manual Dashboard templates. However, three practical gaps limit storefront readiness and operator ergonomics:

1. **Flat SVG Silhouettes Limit Packshot & Lifestyle Realism:** `SharpMockupCompositorAdapter` currently renders synthetic flat SVG silhouettes (`buildStudioSilhouetteSvg`). Without real garment seams, collar ribbing, fabric weave, torso taper, and wrinkle displacement, `STUDIO_2D` packshots look artificial on PDPs and give `GeminiMockupAdapter` a weak reference image for `AI_LIFESTYLE` scenes.
2. **Single-`colorHex` Tinting Breaks Across Textile Patterns:** Recoloring a single base photo with `colorHex` works within one textile finish (e.g., heather-to-heather or solid-to-solid), but produces inaccurate textures across distinct finishes—tinting a solid white tee cannot synthesize marled heather flecks, tinting a heather tee injects grain onto solid black, and tinting cannot reproduce multi-color or contrast textiles (`camo`, `tie-dye`, `raglan`, `ringer`).
3. **Gelato Exposes No Mockup or Editor API:** Gelato provides neither a standalone mockup-rendering endpoint nor an embeddable template editor (`ecommerce.gelatoapis.com/v1/templates/{templateId}` is read-only), while its Dashboard catalog still provides clean studio blank photos (`1000×1000` on `#FFFFFF`) and physical print-area specs (e.g., `12"×16"` PDFs).

## Decision

1. **3-Tier Textile-Aware `StudioBlankBase` Resolution:**
   - Replace static category-only SVG lookup with a persisted, 3-tier resolution hierarchy inside `services/creative-studio`:
     - **Tier 1 (`NONE` — Exact Colorway Photo):** Match `(blankFamilyKey, view, colorSlug)` for non-tintable patterns (`PATTERNED`: camo, tie-dye, striped, raglan, ringer) or hero overrides. Skip recoloring and run only geometry warp + wrinkle displacement + DTG ink shading.
     - **Tier 2 (`RECOLOR` — Textile-Finish Base):** Match `(blankFamilyKey, view, textilePattern)` (`SOLID`, `HEATHER`, `GARMENT_DYED`, `RIGID`) and recolor the garment mask to `colorHex` using luminance-preserving tone curves before warping and shading. Two base photos (`SOLID` + `HEATHER`) cover 40+ standard colorways.
     - **Tier 3 (`SVG` — Category Fallback):** Fall back to the existing category silhouette (`STUDIO_BLANK_BASES`) whenever a blank family is uncalibrated, so long-tail catalog browsing and mockup jobs never hard-fail.
   - Deterministically infer `TextilePattern` (`SOLID` | `HEATHER` | `GARMENT_DYED` | `PATTERNED` | `RIGID`) from supplier attributes (`GarmentColor`, `Primary fabric type`, `category`).

2. **One-Time Calibration & Content-Addressed `BlankAssetPack` Storage (`INV-CREATIVE-01`):**
   - On blank upload (`POST /v1/studio-bases`), `services/creative-studio` validates a clean studio backdrop, extracts an anti-aliased garment alpha mask, fits torso contour geometry (`centerX(y)`, `width(y)`), decomposes luminance bands (`broad_illum`, `wrinkle_smooth`, `fabric_grain`) into pre-computed 2-channel wrinkle displacement (`displacement.png`) and shading/weave (`lighting.png`) maps, and writes an immutable `BlankAssetPack` under `blanks/${contentHash}/{base,mask,displacement,lighting}.png` in MinIO/S3.
   - Persist `StudioBlankBase` records and `BlankGeometryCalibration` in Postgres (`creative.studio_blank_bases`) so operators calibrate each blank family once and render unlimited designs in milliseconds.

3. **Pure TypeScript + `sharp` Raw-Buffer Compositor (Zero Python Runtime):**
   - Implement vectorized bilinear warp, cylindrical drape foreshortening, gradient wrinkle displacement, luminance-preserving recoloring, and substrate-aware DTG ink shading (light cotton weave bleed vs. dark/patterned white-underbase simulation) directly in TypeScript via `sharp(...).raw().toBuffer()` + `Float32Array` inside `services/creative-studio/src/infrastructure/adapters/imaging/`.
   - Keep an in-memory LRU cache of decoded `BlankAssetPack` typed buffers keyed by `(blankBaseId, contentHash)` so per-colorway renders execute in ~100–250 ms without spawning Python subprocesses or sidecar containers.

4. **Dual-Reference `GeminiMockupAdapter` for `AI_LIFESTYLE`:**
   - Pass **both** the photorealistic, wrinkle-warped `STUDIO_2D` composite (`studioCompositeBytes`) **and** the crisp original `ArtworkPackage` (`artworkBytes`) to `GeminiMockupAdapter`, alongside semantic textile context (`colorName`, `textilePattern`, `category`, `view`).
   - The 2D composite anchors garment silhouette, textile texture/pattern, and chest scale; the original artwork image locks fine details (eyes, whiskers, small typography) against AI softening.

5. **Two-Loop Product Catalog User Journey (`apps/dashboard`):**
   - **Slow Loop (Once per Blank Family — `/studio/blanks` & `/raw-products`):** Operators see `BlankReadinessStatus` badges (`PHOTOREAL_READY`, `PARTIAL`, `SVG_FALLBACK`) on `/raw-products`, upload front/back blank photos per textile finish or specialty colorway, drag/confirm the print zone against Gelato's PDF specs, and preview live colorway swatches before saving.
   - **Fast Loop (Daily Merchandising — `/offers/[id]` & `/bundles/[id]`):** Operators curate colorways with automatic textile resolution and inline missing-pattern warnings (e.g., missing `PATTERNED` photo for `Camo`), generate deterministic `$0` `STUDIO_2D` packshots for all selected colorways, opt-in to 1–2 hero colorways for `AI_LIFESTYLE` scenes, and verify margins before `READY_FOR_REVIEW`.

## Alternatives Considered

- **Gelato `:create-from-template` + Browser UI Automation Bot:** Rejected because Gelato Dashboard automation is brittle (MFA, Cloudflare, canvas UI drift), violates ToS risk boundaries, locks listings to Gelato templates, and produces generic supplier mockups.
- **Python / NumPy Sidecar Container for Image Warping:** Rejected to avoid extra container runtime overhead, IPC serialization latency, and multi-language build complexity when `sharp` raw buffers + `Float32Array` execute natively inside `creative-studio`.
- **Third-Party PSD Mockup SaaS (Dynamic Mockups / SudoMock):** Deferred. `MockupCompositorPort` remains strictly behind Clean Architecture boundaries so an external PSD adapter can still be swapped in later without domain or UI churn.
- **Pure AI Generation for All Colorways:** Rejected because generative models distort small text/logos across colorways and multiply API cost/latency; AI stays scoped to opt-in hero lifestyle scenes anchored by deterministic 2D composites.

## Consequences & Guardrails

- **Architecture & ACL Isolation:** `sharp` and `@google/genai` remain strictly confined to `services/creative-studio/src/infrastructure/adapters/` per `.dependency-cruiser.cjs` and `tests/architecture/architecture.test.ts`; `domain/` stays pure with zero I/O imports.
- **Storage Immutability (`INV-CREATIVE-01`):** `BlankAssetPack` blobs use content-addressed S3 keys (`blanks/${contentHash}/...`) and are never mutated in place; calibration edits update coordinates/metadata and bump a deterministic calibration hash or cache key.
- **Provider Safety (`INV-SAFE-01`):** `PROVIDER_MODE=mock` exercises the real local `sharp` 2D warp/recolor compositor and deterministic local dual-reference `GeminiMockupAdapter` fixtures with zero outbound network calls.
- **RBAC (`INV-AUTH-01`):** `viewer` reads bases and readiness; `operator`+ uploads, calibrates, previews, and renders; `admin` deletes `StudioBlankBase` records (never deleting referenced historical `MockupAsset` blobs).
