# Feature Spec 008: Guided Multimodal Product Photos, Print Guides & AI Mockups

- **Status:** Approved
- **Owner:** Creative / Merchandising / Platform
- **Affected Bounded Contexts:** `creative-studio`, `merchandising`, `workflows`, `dashboard`
- **Related ADRs:** [0009-guided-multimodal-ai-mockups](../../architecture/0009-guided-multimodal-ai-mockups.md), [0008-cilqe-product-template-wizard-and-print-spec-parsing](../../architecture/0008-cilqe-product-template-wizard-and-print-spec-parsing.md), [0013-openrouter-and-vision-apparel-pipeline](../../architecture/0013-openrouter-and-vision-apparel-pipeline.md)
- **Auth Dependency:** [002-dashboard-auth](../002-dashboard-auth/spec.md) (`@cilqe/auth` JWT identity & RBAC)
- **Beads Epic:** `cilqe-008`

---

## 1. Problem & Goal

In Spec 007, Step 4 ("Images & Print Zones") of the Cilqe Product Template Wizard required operators to upload studio blanks strictly on a pure-white `#FFFFFF` (or transparent) background, match textile-pattern checklists (`SOLID`, `HEATHER`, `PATTERNED`), and manually drag/resize a 2D pixel print box (`StudioBlankBase`). That workflow blocks real-world merchandising when operators want to:

1. Upload **multiple real product photos** per printable side (`Front`, `Back`, sleeves, neck) — including flat-lays, studio shots, or on-model photographs on **any background** without `422 INVALID_BLANK_BACKGROUND`.
2. Attach **multiple print placement & size guides** (PDFs or PNG/JPEG/WebP images) per side showing where prints appear and at what physical dimensions (`in` / `cm` / `300+ DPI`).
3. Supply those photos, guides, placement notes, and an artwork directly to **Gemini Multimodal AI** (`gemini-nano-banana-2.1`) so the model places the artwork accurately on the right spot and scale and produces realistic mockups — both inside Wizard Step 4 and automatically when rendering mockups for stamped Offers and Bundles.

### Goal
1. **Unrestricted Multi-Photo Reference Gallery (`services/creative-studio`):**
   - Introduce `ProductReferencePhoto` (`/v1/reference-photos`) accepting PNG/JPEG/WebP (`>= 200x200` px, `<= 25 MB`) on **any background** (flat-lay, on-model, textured/colored studio backdrop), persisted in `creative.product_reference_photos` and content-addressed MinIO/S3 (`reference-photos/${contentHash}.${ext}`).
2. **Multi-Guide Print Spec Listing & Guided Multimodal Preview (`services/creative-studio`):**
   - Add `GET /v1/print-specs?ids=...` to retrieve attached `PrintSpecDocument` guides when resuming a draft or editing a template.
   - Add `POST /v1/mockups/guided-preview` sending product reference photos + print guides (PDF/image) + placement dimensions/notes + artwork directly to `GeminiMockupAdapter.generateGuidedMockup` (`gemini-nano-banana-2.1`, with deterministic offline `sharp` compositing in `PROVIDER_MODE=mock`).
3. **Persist Guided Photos & Guides on `CilqeProductTemplate` (`services/merchandising`):**
   - Extend `ProductTemplatePrintZoneDto` and `CilqeProductTemplateDto` with `referencePhotoIds[]`, `printSpecIds[]`, and `placementNotes`.
   - Allow publishing `ACTIVE` when every declared `printZone` has `>= 1` `referencePhotoIds` **or** `>= 1` `studioBlankBaseIds` (at `>= 300 DPI` positive dimensions).
4. **Streamlined 3-Part Step 4 Studio & Offer/Bundle Propagation (`apps/dashboard` & `services/workflows`):**
   - Auto-discover all available supplier print zones (`POST /v1/providers/{provider}/catalogs/{catalogUid}/print-zones` + `POST /v1/print-profiles/resolve`) and render them in a sticky `Print Sides` switcher (`Front`, `Back`, `Left Sleeve`, `Right Sleeve`, `Neck Inner`, etc.) with readiness badges.
   - Replace Wizard Step 4 with: (1) Multi-photo Front/Back/side gallery, (2) Multi-file PDF/image print guides (auto-syncing multi-side detections) + print size & placement notes (with collapsible advanced DPI/px specs), (3) Optional `Preview Mockups` section with artwork selector/inline uploader, ready-side multi-select, curated colorway multi-select (recoloring the product to each selected `colorHex`), and Remove/Clear-all controls on generated previews.
   - Propagate `referencePhotoIds`, `printSpecIds`, `placementNotes`, `widthInches`, `heightInches`, and `useGuidedAi` through `CreateMockupRenderJobRequest`, `MockupRenderWorkflowInput`, `CreativeStudioActivities`, and Offer/Bundle detail pages.

### Explicit Non-Goals
- Removing or breaking legacy `/v1/studio-bases` and `/studio/blanks` (Spec 006 remains functional for operators using `SharpMockupCompositorAdapter`).
- External cloud OCR services outside Gemini / local `poppler-utils` + `sharp`.
- Stage 3 Shopify Admin GraphQL publishing or Gelato Orders v4 checkout submission.

---

## 2. Ubiquitous Language & Domain Rules

All terms follow [glossary.md](../../domain/glossary.md) and invariants in [invariants.md](../../domain/invariants.md).

- **`ProductReferencePhoto`:** Content-addressed product photograph (`id`, `blankFamilyKey`, `category`, `view`, `label`, `notes`, `contentHash`, `storageKey`, `mimeType`, `widthPx`, `heightPx`, `imageUrl`) on any background used as visual input for guided AI mockup generation.
- **`ProductTemplatePrintZone`:** Extended with `referencePhotoIds?: string[]`, `printSpecIds?: string[]`, and `placementNotes?: string | null` while keeping `printSpecId` and `studioBlankBaseIds` backwards-compatible.

### Domain Rules & Invariants
1. **Any-Background Reference Photos:** `ProductReferencePhoto` validation checks image integrity, MIME type (`image/png`, `image/jpeg`, `image/webp`), file size (`<= 25 MB`), and minimum pixel dimensions (`>= 200x200` px) via `sharp`, normalizing orientation (`EXIF` rotate) and `sRGB` color space **without** rejecting non-white or lifestyle backgrounds.
2. **Print Readiness (`INV-PRINT-01`):** Every declared `ProductTemplatePrintZone` must still declare positive `widthInches > 0`, `heightInches > 0`, and `minDpi >= 300`, plus at least one `referencePhotoIds` or `studioBlankBaseIds` entry before `CilqeProductTemplate` can transition to `ACTIVE`.
3. **Content-Addressed Storage (`INV-CREATIVE-01`):** Reference photos are stored once under `reference-photos/${contentHash}.${ext}` using `putObjectIfAbsent`.
4. **Provider Safety (`INV-SAFE-01`):**
   - `CREATIVE_PROVIDER_MODE=mock` (or `PROVIDER_MODE=mock`) performs deterministic local `sharp` compositing of the artwork onto the primary reference photo (proportional to `widthInches`/`heightInches`) and applies luminance-preserving foreground pixel recoloring when `colorHex` is supplied, with zero outbound API calls (`engine: 'GEMINI_MOCK'`).
   - `CREATIVE_PROVIDER_MODE=sandbox|live` uses `createAiMockupGenerator`: when `OPENROUTER_API_KEY` is configured (see Spec 012), `HybridAiMockupAdapter` + `OpenRouterRelightAdapter` routes all prompts (`STANDARD_2K`, `HERO_PRO`, blank synthesis, lifestyle scenes) to `google/gemini-3.1-flash-image` with native aspect-ratio preservation (`pickNearestAspectRatio`) and fold-aware DTG compositing; otherwise requires `GEMINI_API_KEY` and calls `@google/genai` `ai.interactions.create` (`engine: 'GEMINI_MULTIMODAL'`).
5. **Idempotency (`INV-SAFE-02`):** `POST /v1/reference-photos` honors `Idempotency-Key` + SHA-256 `request_hash` (`201` created, `200` replay, `409` conflict).
6. **RBAC (`INV-AUTH-01`):** `viewer` can `GET /v1/reference-photos*` and `GET /v1/print-specs*`; `operator`+ can upload/delete reference photos, parse print specs, run `POST /v1/mockups/guided-preview`, and submit mockup jobs.

---

## 3. Contract & Schema Changes

- **JSON Schema (`contracts/jsonschema/domain-primitives.json`) + `scripts/codegen.mjs`:**
  - Add `ProductReferencePhotoDto`, `GenerateGuidedMockupPreviewRequest` (with AJV validator), `GenerateGuidedMockupPreviewResponseDto`, `SupplierPrintZoneDto`, `CatalogFamilyPrintZonesRequest` (with AJV validator), and `CatalogFamilyPrintZonesResponseDto`.
  - Extend `CreateMockupRenderJobRequest`, `ProductTemplatePrintZoneDto`, `CilqeProductTemplateDto`, `CreateProductTemplateRequest`, and `UpdateProductTemplateRequest` with optional `referencePhotoIds`, `printSpecIds`, `placementNotes`, and `useGuidedAi`.
- **OpenAPI (`contracts/openapi/creative-studio.yaml` v0.5.0, `contracts/openapi/merchandising.yaml` v0.4.0 & `contracts/openapi/catalog-templates.yaml` v0.6.0):**
  - Add `/v1/reference-photos`, `/v1/reference-photos/{id}`, `/v1/reference-photos/{id}/image`, `/v1/print-specs`, and `/v1/mockups/guided-preview`.
  - Add `POST /v1/providers/{provider}/catalogs/{catalogUid}/print-zones` to discover all available supplier print zones (`Front`, `Back`, `Left Sleeve`, `Right Sleeve`, `Neck Inner`, `Neck Outer`, etc.) for a blank family.
  - Mirror schema extensions in `merchandising.yaml`.
- **Temporal (`packages/temporal-contracts/src/index.ts`):**
  - Extend `MockupRenderWorkflowInput`, `renderStudioComposite`, and `generateAiLifestyleScene` with optional `referencePhotoIds`, `printSpecIds`, `placementNotes`, `widthInches`, `heightInches`, and `useGuidedAi`.
- **Database Migration (`services/creative-studio/drizzle/0003_product_reference_photos.sql`):**
  - Create `creative.product_reference_photos` with `idempotency_key` unique index and `(blank_family_key, view)` lookup index.

---

## 4. Edge Cases, Failure Modes & Provider Safety

1. **Multi-File Uploads (`@fastify/multipart` `files: 1`):** Frontend uploads each selected photo or print guide sequentially/concurrently as an individual multipart request so each file retains independent idempotency and error reporting.
2. **Gemini Multimodal Input Budget:** `GeminiMockupAdapter.generateGuidedMockup` caps attachments at up to 5 reference photos + up to 4 print guides + 1 artwork image (<= 10 total, safely within `gemini-nano-banana-2.1`'s 14-reference limit). PDF guides exceeding 10 MB automatically fall back to their normalized `preview.png`.
3. **Draft Resumption & Legacy Templates:** Existing templates carrying only `studioBlankBaseIds` and `printSpecId` continue working seamlessly; `ProductTemplateWizardClient` normalizes legacy `printSpecId` into `printSpecIds` and fetches attached specs via `GET /v1/print-specs?ids=...`.
4. **Offer/Bundle Automatic Guided AI:** When `OfferDetailClient` or `BundleDetailClient` renders mockups for an item linked to a `CilqeProductTemplate` with `referencePhotoIds`, it forwards `referencePhotoIds`, `printSpecIds`, `placementNotes`, and `useGuidedAi: true` into `POST /v1/mockup-jobs`.

---

## 5. Acceptance Criteria (Given / When / Then)

- **AC-01 (Contracts & Codegen Sync):** `pnpm contracts:lint` and `pnpm contracts:check` pass with zero drift after regenerating `@cilqe/generated-types`.
- **AC-02 (Any-Background Reference Photo Upload):** Given an `operator`, `POST /v1/reference-photos` accepts a dark/textured lifestyle or studio photo (`>= 200x200` px) without `INVALID_BLANK_BACKGROUND`, persists it in `creative.product_reference_photos`, serves it at `GET /v1/reference-photos/{id}/image`, honors `Idempotency-Key` (`200` replay / `409` conflict), and rejects `viewer` with `403`.
- **AC-03 (Multi-Guide Print Spec Retrieval):** Uploading multiple PDF/image guides via `POST /v1/print-specs/parse` and querying `GET /v1/print-specs?ids=...` returns all matching `PrintSpecDocumentDto` records.
- **AC-04 (Guided Multimodal Mockup Preview & Colorway Recoloring):** Calling `POST /v1/mockups/guided-preview` with `referencePhotoIds[]`, `printSpecIds[]`, `placementNotes`, `artworkPackageId`, and optional `colorHex`/`colorName` returns `200 GenerateGuidedMockupPreviewResponseDto` with `engine: 'GEMINI_MOCK'` (offline in `PROVIDER_MODE=mock`) or `'GEMINI_MULTIMODAL'` (`sandbox|live`), `referencePhotoCount`, `printGuideCount`, and product pixels recolored toward `colorHex` when provided.
- **AC-05 (`CilqeProductTemplate` Publish with Reference Photos):** `CilqeProductTemplate` transitions to `ACTIVE` when every declared `printZone` has `>= 1` `referencePhotoIds` (even with `studioBlankBaseIds: []`) and `minDpi >= 300`, persisting `referencePhotoIds`, `printSpecIds`, and `placementNotes`.
- **AC-06 (Streamlined Wizard Step 4 UX):** Step 4 automatically loads supplier print zones into a sticky `Print Sides` bar (`supplier-print-zone-tabs` with `placement-tab-default`, `placement-tab-back`, `placement-tab-sleeve_left`, etc.), a multi-photo reference gallery (`reference-photo-file-input`), a multi-guide PDF/image uploader & list (`print-spec-file-input`, auto-syncing multi-side guides), print size + placement notes inputs (with collapsible advanced DPI/px specs), and an optional `Preview Mockups` studio with artwork selector + inline uploader, ready-side chips (`mockup-side-selector`), colorway chips (`mockup-color-selector`), guided mockup generator (`generate-guided-mockup-btn`), and per-card Remove / Clear-all buttons (`remove-guided-mockup-btn`, `clear-guided-mockups-btn`) on generated mockups (`guided-mockup-preview-img`).
- **AC-07 (Offer & Bundle Propagation):** `mockupRenderWorkflow` and Offer/Bundle mockup job creation propagate `referencePhotoIds`, `printSpecIds`, `placementNotes`, `widthInches`, `heightInches`, and `useGuidedAi`, using `generateGuidedMockup` when reference photos are supplied.
- **AC-08 (Architecture & Clean DDD):** `pnpm arch:check` passes with `sharp` and `@google/genai` confined to `services/creative-studio/src/infrastructure/adapters/`.
- **AC-09 (Full Verification & E2E):** Updated unit/server/workflow tests, Playwright E2E (`product-template-wizard.spec.ts`), and `pnpm verify` all exit `0`.

---

## 6. Beads Decomposition Checklist

- [x] Spec approved and linked to Beads Epic
- [x] Contracts & `@cilqe/temporal-contracts` updated and regenerated
- [x] `services/creative-studio` reference photos, guided preview, and worker activities implemented
- [x] `services/merchandising` and `services/workflows` updated
- [x] `apps/dashboard` Step 4 redesign and Offer/Bundle wiring implemented
- [x] Tests and `pnpm verify` passing
