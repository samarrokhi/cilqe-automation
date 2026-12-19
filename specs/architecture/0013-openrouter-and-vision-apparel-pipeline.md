# ADR-0013: Hybrid OpenRouter Relighting & Object-Aware Vision Pipeline for Apparel Mockups

- **Status:** Accepted
- **Date:** 2026-12-18
- **Bounded Context:** `creative-studio` (`services/creative-studio`)
- **Related ADRs:** [ADR-0007](./0007-layered-photorealistic-mockup-engine.md), [ADR-0009](./0009-multimodal-ai-guided-mockup-pipeline.md)

## Context

Empirical evaluation of offline CIE Lab seeded segmentation + color unmixing against commercial on-model portrait photography (e.g., black cropped crewneck T-shirt with overlapping curly hair against a light studio wall) demonstrated three physical limits:

1. **Color-Space Ambiguity:** Near-black cotton, dark hair curls, inner-arm shadows, and dark charcoal seams share overlapping `(L*, a*, b*)` regions that cannot be cleanly separated at arbitrary resolution without semantic human/apparel parsing and sub-pixel alpha matting.
2. **8-Bit Dark-to-Light SNR Collapse:** Lifting a black 8-bit garment (`L* < 35`) to light Ash or White crushes cloth micro-folds, ribbing, and key-light modeling unless a photoreal neutral cotton surface is synthesized first.
3. **Standalone Generative Drift:** Calling OpenRouter image models (`black-forest-labs/flux.2-pro`, `google/gemini-3.1-flash-image`) directly re-encodes non-garment regions through a VAE (measurable face/wall/shorts drift across colorways), drifts $\Delta E_{00} \approx 3.4\text{–}5.9$ from supplier hex codes, and cannot be pixel-masked via `markup` (which FLUX and Gemini ignore).

## Decision

Adopt a **4-Stage Hybrid Vision + Generative Relighting + Physics-Based DTG Compositing Architecture** isolated strictly behind Clean Architecture ports and adapters:

1. **Stage 1 (Optional GPU Vision Calibration — `GarmentCalibrationVisionPort`):**
   - `HttpVisionCalibrationAdapter` (`src/infrastructure/adapters/vision/`) calls a scale-to-zero Python GPU worker (`VISION_WORKER_URL`, e.g., Modal running `fashn-ai/fashn-human-parser` + `SAM 2.1` + `ViTMatte-B` + `Fast Multi-Level FG` + `marigold-iid-lighting-v1-1` + `marigold-normals-v1-1`).
   - Returns sub-pixel `garmentAlphaPng`, `hairAlphaPng`, `decontaminatedHairFgPng`, `normalMapPng`, `diffuseShadingPng`, `isFlatLay`, and `sourceMedianL`.
   - Degrades gracefully (`null`) when `VISION_WORKER_URL` is unset or `CREATIVE_PROVIDER_MODE=mock`.
2. **Stage 2B & Guided Placement (Generative Relighting + Multi-Reference Artwork Placement — `GarmentRelightPort`):**
   - `OpenRouterRelightAdapter` (`src/infrastructure/adapters/openrouter/`) calls `POST /api/v1/images` (or `/api/v1/chat/completions` fallback) with `input_references` supporting `[referencePhoto, altPhoto?, printGuides?, swatch?, artwork]`, defaulting **all** prompts (`STANDARD_2K`, `HERO_PRO`, `synthesizePatternedBlank`, `generateLifestyleScene`, and default `openrouter` guided artwork placement) to `google/gemini-3.1-flash-image` (overridable via `OPENROUTER_IMAGE_MODEL` and `OPENROUTER_HERO_IMAGE_MODEL`), gated strictly by `CREATIVE_PROVIDER_MODE` and `AI_MOCKUP_PROVIDER` (`INV-SAFE-01`).
   - Preserves native portrait/landscape aspect ratio (`pickNearestAspectRatio`), eliminating forced `2000×2000` square pillarboxing.
   - `HybridAiMockupAdapter` supports default `openrouter` multi-reference artwork placement (caching generated WebP outputs and optionally locking non-garment pixels when `VISION_WORKER_URL` layers exist) as well as `OPENROUTER_ARTWORK_PLACEMENT=deterministic` to route through `guided-dtg-compositor.ts`.
3. **Stage 2C & Stage 3 (Deterministic $\Delta E_{00}$ Calibration + Native-Aspect Fold-Aware DTG — `adapters/imaging/`):**
   - `guided-dtg-compositor.ts` composites relit garment surfaces strictly inside `garmentAlpha` (locking non-garment pixels bit-for-bit when vision layers exist), runs iterative CIELAB $\Delta E_{00}$ calibration toward supplier `colorHex`, synthesizes subtle directional hair-on-shoulder contact shadow, warps artwork using surface normals / smooth fold gradients, applies matte ink floor + cotton knit grain via `blendDtgInkPixelLinear`, and re-composites `hairAlpha` on top of overlapping print edges.
   - `HybridAiMockupAdapter` caches calibrated vision layers and relit colorway blanks per `(photoHash, colorway, finish)` so subsequent artwork placements render in milliseconds.

## Consequences

- **Clean Architecture & ACL Isolation:** `sharp` stays strictly confined to `adapters/imaging/` and `adapters/gemini/`; `adapters/openrouter/` and `adapters/vision/` contain zero `sharp` imports and zero external SDK lock-in (`fetch`-only ACLs), matching `adl/structure/creative-studio.adl` and `.dependency-cruiser.cjs`.
- **Incremental Rollout:** Setting `OPENROUTER_API_KEY` + `CREATIVE_PROVIDER_MODE=live` immediately upgrades mockup quality and fixes portrait aspect ratios; adding `VISION_WORKER_URL` adds bit-exact outside-mask locking, $\Delta E_{00}$ clamping, and 3D-normal drape warping with zero further API changes.
