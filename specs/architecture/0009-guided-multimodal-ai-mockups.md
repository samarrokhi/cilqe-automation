# ADR 0009: Guided Multimodal AI Mockups via Reference Photos & Print Guides

- **Status:** Accepted
- **Date:** 2026-12-06
- **Related Spec:** [008-guided-multimodal-product-mockups](../features/008-guided-multimodal-product-mockups/spec.md)

## Context

Spec 006 and Spec 007 modeled blank photography via `StudioBlankBase`, requiring a uniform `#FFFFFF` studio background (or transparent alpha cutout) so `SharpBlankCalibratorAdapter` could segment the garment, infer torso geometry (`centerXSlope`, `widthSlope`, `wrinkleScalePx`), and perform pixel-level recoloring and bilinear warping inside a manually calibrated `StudioPrintZone` rectangle.

In day-to-day merchandising, however, operators often have real product photographs on varied backgrounds (flat-lays on wooden tables, on-model studio shots, lifestyle scenes, multiple front/back angles) alongside supplier PDF or image print-area specification guides showing exact placement boundaries and dimensions. Forcing these real photos through a white-background segmentation check blocks uploads with `422 INVALID_BLANK_BACKGROUND`, and requiring manual 2D pixel box placement duplicates work already visible in the print guides.

## Decision

1. **Introduce `ProductReferencePhoto` Separately from `StudioBlankBase` (`services/creative-studio`):**
   - Keep `StudioBlankBase` (`/v1/studio-bases`) and its pure-white calibration pipeline untouched so Spec 006 workflows and `/studio/blanks` continue working unchanged.
   - Add `ProductReferencePhoto` (`/v1/reference-photos`, table `creative.product_reference_photos`) accepting PNG, JPEG, and WebP photos (`>= 200x200` px) on **any background**, normalizing orientation and `sRGB` color space while storing content-addressed bytes (`reference-photos/${contentHash}.${ext}`).
2. **Direct Multimodal Mockup Generation via `gemini-nano-banana-2.1`:**
   - Extend `AiMockupGeneratorPort` (`GeminiMockupAdapter.generateGuidedMockup`) to accept multiple product reference photos, multiple print guides (`PDF` documents and/or raster images with parsed area summaries), physical print dimensions (`widthInches`, `heightInches`), `placementNotes`, optional colorway/scene preset, and the target `ArtworkPackage`.
   - In `PROVIDER_MODE=sandbox|live`, send these directly to `gemini-nano-banana-2.1` via `@google/genai` `ai.interactions.create` (staying within the 14-reference multimodal input limit), attaching a `128x128` solid color swatch PNG and explicit recoloring instructions when a target colorway `colorHex` is specified.
   - In `PROVIDER_MODE=mock`, render a deterministic offline `sharp` composite onto the primary reference photo scaled proportionally to `widthInches`/`heightInches` with luminance-preserving foreground pixel recoloring when `colorHex` is specified, with zero outbound network calls (`INV-SAFE-01`).
3. **Store Guided Assets on `CilqeProductTemplate` and Propagate to Offers/Bundles:**
   - Extend `ProductTemplatePrintZoneDto` with `referencePhotoIds[]`, `printSpecIds[]`, and `placementNotes`, and allow `CilqeProductTemplate` to publish `ACTIVE` when each declared zone has either `referencePhotoIds` or `studioBlankBaseIds`.
   - Propagate `referencePhotoIds`, `printSpecIds`, `placementNotes`, `widthInches`, `heightInches`, and `useGuidedAi` through `CreateMockupRenderJobRequest`, `MockupRenderWorkflowInput`, `CreativeStudioActivities`, and Offer/Bundle detail pages.

## Alternatives Considered

- **Option A — Relax `INVALID_BLANK_BACKGROUND` inside `SharpBlankCalibratorAdapter`:** Rejected because `SharpMockupCompositorAdapter` relies on alpha/white-background segmentation to build `mask.png`, `displacement.png`, and `lighting.png`; dark/busy backgrounds would corrupt mask extraction and produce broken 2D warps.
- **Option B — Only generate guided AI previews inside Step 4 without persisting on `CilqeProductTemplate`:** Rejected because Offer and Bundle mockup jobs would fall back to synthetic SVG silhouettes instead of using the operator's uploaded front/back photos and print guides.

## Consequences & Guardrails

- **Easier:** Operators can upload any front/back product photos and multiple PDF/image print guides in Step 4 and immediately generate realistic artwork mockups in both the Wizard and downstream Offers/Bundles.
- **Trade-offs:** Live AI mockup generation depends on `GEMINI_API_KEY` when `PROVIDER_MODE=sandbox|live`; `PROVIDER_MODE=mock` provides deterministic offline previews for CI and local testing.
- **Enforced Guardrails:**
  - `pnpm arch:check` and `tests/architecture/architecture.test.ts` ensure `sharp` and `@google/genai` remain strictly isolated inside `services/creative-studio/src/infrastructure/adapters/`.
  - `INV-PRINT-01` still enforces `minDpi >= 300` and positive physical dimensions on every `ProductTemplatePrintZone`.
  - `INV-CREATIVE-01`, `INV-SAFE-01`, `INV-SAFE-02`, and `INV-AUTH-01` apply identically to `/v1/reference-photos` and `/v1/mockups/guided-preview`.
