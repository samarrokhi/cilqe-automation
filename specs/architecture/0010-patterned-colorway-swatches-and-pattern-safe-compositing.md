# ADR 0010: Patterned Colorway Swatches, Contrast Splits & Pattern-Safe 2D Compositing

- **Status:** Accepted
- **Date:** 2026-12-11
- **Related Spec:** [009-patterned-colorways-and-swatch-guided-mockups](../features/009-patterned-colorways-and-swatch-guided-mockups/spec.md)
- **Extends:** [ADR 0009: Guided Multimodal AI Mockups via Reference Photos & Print Guides](./0009-guided-multimodal-ai-mockups.md), [ADR 0007: Photoreal Blank Asset Packs, Textile-Aware Compositing & Dual-Reference Lifestyle Mockups](./0007-photoreal-blank-asset-packs-and-dual-ref-lifestyle.md)

## Context

Specs [006](../features/006-photoreal-blank-assets-and-dual-ref-mockups/spec.md) and [008](../features/008-guided-multimodal-product-mockups/spec.md) introduced `TextilePattern` (`PATTERNED`) and `ProductReferencePhoto` guided multimodal mockups (`gemini-nano-banana-2.1`). In real merchandising across patterned and multi-color blank SKUs (camo, stripes, tie-dye, raglan, ringer, crystal/mineral wash), four gaps reduce mockup quality:

1. **Unscoped `ProductReferencePhoto` & Hex-Swatch Contradiction:** `ProductReferencePhoto` has no `colorSlug`, `textilePattern`, or `photoRole`, and `GeminiMockupAdapter.generateGuidedMockup` attaches a `128x128` single-hex PNG (often fallback `#475569`) with a `COLOR RECOLORING REQUIREMENT` prompt even when a patterned photo or fabric swatch is needed or already provided.
2. **Monolithic `PATTERNED` Classification & Frontend/Backend Drift:** `studio-blank-base.ts` and `wizard-helpers.ts` maintain separate regexes, neither inspecting `familyName` or multi-color slash strings (`"White / Black"`) for raglans/ringers, nor distinguishing repeating patterns from organic dyes or two-tone contrast cuts.
3. **2D Compositor Pattern Artifacts:** `SharpBlankCalibratorAdapter` uses per-pixel `distWhite` thresholding (cutting transparent holes inside white stripes, white tie-dye, or white raglan bodies), and `SharpMockupCompositorAdapter` derives fold/wrinkle displacement from the pattern's own luminance (causing camo/stripe edges to warp and blotch printed artwork).
4. **`1K` Guided Output:** `GeminiMockupAdapter` omitted `response_format` (`image_size: '2K'`), capping generated mockups at `1024x1024` upscaled to `1200x1200` rather than `2000x2000`.

## Decision

1. **Split `PATTERNED` Into Three Handling Subtypes (`PatternSubtype`):**
   - Keep `TextilePattern` (`SOLID | HEATHER | GARMENT_DYED | PATTERNED | RIGID`) backwards-compatible and add optional `PatternSubtype` (`CONTRAST_TRIM | ALLOVER_REPEAT | ORGANIC_DYE`) plus `ColorwayContrastSpec` (`bodyHex`, `accentHex`, `accentZone`).
   - Consolidate `classifyTextileAppearance` and `inferTextilePattern` in `@cilqe/domain-primitives/textile-pattern` (pure zero-I/O TypeScript) so backend services and `apps/dashboard` share one source of truth.
2. **Role- & Colorway-Scoped `ProductReferencePhoto` (`ReferencePhotoRole`):**
   - Extend `ProductReferencePhoto` with `photoRole` (`PRODUCT_BASE | COLORWAY_EXACT | PATTERN_SWATCH`), `colorSlug`, `textilePattern`, and `patternSubtype`.
   - Resolve references deterministically per `(view, colorSlug)` in priority order: `EXACT_PHOTO` (omit hex swatch and forbid recoloring) → `SWATCH_TRANSFER` (attach `PATTERN_SWATCH` image + base photo) → `CONTRAST_SPLIT` (attach `256x128` labeled split-color swatch) → `SOLID_RECOLOR`.
   - Add Stage-1 cached blank synthesis (`POST /v1/reference-photos/synthesize`) to generate and store a reusable `COLORWAY_EXACT` blank photo once per colorway before downstream artwork placement.
3. **Pattern-Safe 2D Compositing & Tile Warping (`sharp`):**
   - Replace per-pixel white thresholding with exterior BFS flood-fill segmentation (`extractExteriorWhiteMask`) so interior white areas stay opaque.
   - Allow `SharpMockupCompositorAdapter` to borrow clean fold/displacement maps from a family `SOLID` sibling (`lightingSourceBase`) or fall back to damped wrinkle/fold shading, paired with local variance-aware DTG white-underbase ink simulation and `renderTiledPatternCanvasLinear` for repeating swatches.
4. **Native `2K` Output & Optional `HERO_PRO` Tier:**
   - Pass `response_format: { type: 'image', aspect_ratio: '1:1', image_size: '2K' }` to `ai.interactions.create` and normalize outputs to `2000x2000` WebP, with optional `outputQuality: 'HERO_PRO'` selecting `gemini-3-pro-image`.

## Alternatives Considered

- **Option A — Require Manual Studio Photos for Every Single Camo/Raglan/Tie-Dye Variant:** Rejected because suppliers frequently provide fabric swatch tiles or two-tone color names without clean blank packshots for every angle.
- **Option B — Run Python/OpenCV Segmentation or Generative Inpainting for Every Packshot:** Rejected to preserve pure TypeScript + `sharp` runtime determinism, `$0` packshot rendering, and crisp unmodified artwork typography.

## Consequences & Guardrails

- **Clean Architecture (`pnpm arch:check`):** `@cilqe/domain-primitives/textile-pattern` remains pure with zero Node/I/O imports so Next.js client components can import it safely; `sharp` and `@google/genai` remain strictly confined to `services/creative-studio/src/infrastructure/adapters/`.
- **Backwards Compatibility:** Legacy `ProductReferencePhoto` rows default `photoRole` to `'PRODUCT_BASE'` with nullable `colorSlug`/`textilePattern`/`patternSubtype`.
- **Provider Safety (`INV-SAFE-01` & `INV-SAFE-02`):** `PROVIDER_MODE=mock` executes offline flood-fill masking, tiled linear-RGB swatch rendering, and deterministic blank synthesis with zero outbound network calls; `POST /v1/reference-photos/synthesize` enforces `Idempotency-Key` + SHA-256 `request_hash`.
