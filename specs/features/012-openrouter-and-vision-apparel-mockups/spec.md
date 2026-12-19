# Feature Spec 012: OpenRouter Apparel Relighting, Vision Calibration ACL & Native-Aspect DTG Pipeline

- **Status:** Approved
- **Owner:** Creative / Platform
- **Affected Bounded Contexts:** `creative-studio`, `infra`
- **Related ADRs:** [0013-openrouter-and-vision-apparel-pipeline](../../architecture/0013-openrouter-and-vision-apparel-pipeline.md), [0009-guided-multimodal-ai-mockups](../../architecture/0009-guided-multimodal-ai-mockups.md)
- **Related Specs:** [008-guided-multimodal-product-mockups](../008-guided-multimodal-product-mockups/spec.md)

---

## 1. Problem & Goal

In Spec 008–010, two gaps limited photorealistic quality on complex on-model apparel photos (e.g., dark cropped T-shirts with curly hair overlapping shoulders):

1. **Offline/Seeded Heuristic Ceiling (`textile-recolor.ts`):** When lifting very dark 8-bit garments (`L* < 35`) to light colorways (`Ash`, `White`), seeded CIE Lab segmentation and linear shade scaling lost collar ribbing and garment drape, while shadowed skin/hair boundaries risked edge artifacts.
2. **Portrait Cropping & Single-Provider Lock-In (`gemini-mockup.adapter.ts`):** Live Gemini guided calls hardcoded `aspect_ratio: '1:1'` and `fit: 'cover'`, cropping portrait `4:5` photographs into squares, and offline mock mode padded portraits into `2000×2000` square canvases with grey pillarbox bars. Moreover, OpenRouter multimodal image generation (`google/gemini-3.1-flash-image`) was not wired behind a Clean Architecture ACL.

### Goal
1. **OpenRouter Multi-Reference Relighting & Artwork Placement ACL (`services/creative-studio/src/infrastructure/adapters/openrouter/`):**
   - Introduce `GarmentRelightPort` (`domain/ports/garment-relight.port.ts`) and `OpenRouterRelightAdapter` targeting `POST /api/v1/images` (with `POST /api/v1/chat/completions` fallback) supporting multiple `input_references` (`[referencePhoto, altPhoto?, printGuides?, swatch?, artwork]`) and structured `promptOverride`.
   - Default **all** prompt flows (`STANDARD_2K`, `HERO_PRO`, `synthesizePatternedBlank`, `generateLifestyleScene`, and default `openrouter` guided artwork placement) to `google/gemini-3.1-flash-image`, overridable via `OPENROUTER_IMAGE_MODEL` and `OPENROUTER_HERO_IMAGE_MODEL`.
2. **Optional GPU Vision Calibration ACL (`services/creative-studio/src/infrastructure/adapters/vision/` & `vision-worker/`):**
   - Introduce `GarmentCalibrationVisionPort` (`domain/ports/garment-calibration-vision.port.ts`) and `HttpVisionCalibrationAdapter` calling `POST ${VISION_WORKER_URL}/v1/calibrate` (`fashn-ai/fashn-human-parser`, `SAM 2.1`, `ViTMatte-B`, `PyMatting` foreground decontamination, `marigold-normals-v1-1`, and `marigold-iid-lighting-v1-1` in `vision-worker/modal_app.py`), degrading gracefully (`null`) when unset or in `mock` mode.
3. **Native-Aspect Fold-Aware DTG Compositor (`guided-dtg-compositor.ts`) & Hybrid Orchestrator (`hybrid-ai-mockup.adapter.ts`):**
   - Preserve native portrait/landscape aspect ratios (`pickNearestAspectRatio`, `fit: 'inside'` up to `2000px` max side) across both `HybridAiMockupAdapter` and `GeminiMockupAdapter`.
   - Default guided placement (`OPENROUTER_ARTWORK_PLACEMENT=openrouter`, or set `OPENROUTER_ARTWORK_PLACEMENT=deterministic` to fall back to `guided-dtg-compositor.ts`) sends reference photo + synthetic/print guides + swatch + artwork directly to OpenRouter (`google/gemini-3.1-flash-image`) to place artwork photorealistically onto folds and strip visual calibration overlays, enforcing alpha-aware preservation (`OPAQUE RECTANGULAR PRINT REQUIREMENT` forbidding background removal on opaque artworks vs. `TRANSPARENT-BACKGROUND PRINT REQUIREMENT` on transparent PNGs). When `VISION_WORKER_URL` calibration layers are supplied, lock outside-mask pixels bit-for-bit, apply iterative chest-core CIEDE2000 color calibration toward `colorHex`, add directional hair-on-shoulder contact shadow (AO), and composite foreground hair on top of overlapping print pixels.
   - Cache generated mockups / relit blanks and calibration layers in bounded in-memory LRU maps.
4. **Offline On-Model Segmentation Hardening (`textile-recolor.ts`, `gemini-mockup.adapter.ts`):**
   - Harden `extractSeededGarmentMask()` and `refineGarmentBoundaryWithColorUnmixing()` with 3×3 Lab gradient hair texture gating (`workTex` + `workLocalMaxL < 65`), dark-neighbor shoulder morphological opening, closing + corner-preserving majority smoothing, snapshot-safe continuous confidence unmixing, dark-source micro-grain damping, and outermost 1px artwork edge feathering.

---

## 2. Architecture & Safety Invariants

- **Clean Architecture & ACL Isolation (`adl/structure/creative-studio.adl`):**
  - `OpenRouter ACL Adapter` (`src/infrastructure/adapters/openrouter`) and `Vision Calibration ACL Adapter` (`src/infrastructure/adapters/vision`) contain zero `sharp` or database/framework imports (`sharp` remains isolated within `adapters/imaging/` and `adapters/gemini/` per `.dependency-cruiser.cjs`).
- **Provider Safety (`INV-SAFE-01`):**
  - `createAiMockupGenerator({ mode, env })` reads `CREATIVE_PROVIDER_MODE` (falling back to `PROVIDER_MODE`), delegating to offline deterministic rendering when `mode === 'mock'`.
  - When `mode` is `sandbox` or `live` and `OPENROUTER_API_KEY` is configured (unless `AI_MOCKUP_PROVIDER=gemini`), routes guided generation, blank synthesis, and lifestyle scenes through `HybridAiMockupAdapter` (`google/gemini-3.1-flash-image` by default).
- **Environment Configuration (`infra/docker-compose.yml`, `.env.example`):**
  - Pass `OPENROUTER_API_KEY`, `OPENROUTER_IMAGE_MODEL`, `OPENROUTER_HERO_IMAGE_MODEL`, `VISION_WORKER_URL`, `VISION_WORKER_TOKEN`, and `AI_MOCKUP_PROVIDER` to `creative-studio` and `creative-studio-worker`.

---

## 3. Acceptance Criteria

- **AC-01 (OpenRouter Safety & Fallback):** `OpenRouterRelightAdapter` throws on `mode === 'mock'` with zero `fetch` calls, targets `google/gemini-3.1-flash-image` for both `STANDARD_2K` and `HERO_PRO` defaults, sends `aspect_ratio` + `input_references` to `/api/v1/images`, and falls back to `/api/v1/chat/completions` on `4xx`.
- **AC-02 (Graceful Vision Degradation):** `HttpVisionCalibrationAdapter` returns `null` without network calls in `mock` mode or when `VISION_WORKER_URL` is unset, and decodes calibrated PNG layers when configured.
- **AC-03 (Native Aspect Ratio & Caching):** `HybridAiMockupAdapter` renders `4:5` portrait inputs at native portrait dimensions (e.g. `1600×2000`, zero square pillarbox bars) and reuses cached relit blanks across multiple artworks.
- **AC-04 (Pixel Lock, $\Delta E_{00}$ & Hair Occlusion):** When vision calibration layers are supplied, outside-mask wall/skin/shorts pixels remain locked to the original photograph, chest-core green recoloring converges to $\Delta E_{00} < 2.0$, and foreground hair pixels occlude underlying artwork.
- **AC-05 (Gemini Live Aspect-Ratio Fix):** `GeminiMockupAdapter` preserves nearest supported aspect ratio (`pickNearestAspectRatio`) with `fit: 'inside'` instead of forcing `1:1` `fit: 'cover'`.
- **AC-06 (Full Gate & ADL Sync):** `pnpm verify` (`contracts:lint`, `contracts:check`, `lint`, `arch:check` including `adl.test.ts`, `typecheck`, `build`, and all workspace/arch/harness tests) exits `0`.
