# ADR 0012: Risk-Tiered Missing Print Guide Handling, Synthetic Visual Guides & Sample Verification Gates

- **Status:** Proposed
- **Date:** 2026-12-17
- **Related Specs:** [010-missing-print-guide-provenance-and-visual-calibration](../features/010-missing-print-guide-provenance-and-visual-calibration/spec.md), [011-blank-spec-reuse-calibration-samples-and-publish-gates](../features/011-blank-spec-reuse-calibration-samples-and-publish-gates/spec.md)
- **Extends:** [ADR 0006: Template-Less Creative Studio, Hybrid Mockup Generation & Retail Pricing Guardrails](./0006-template-less-creative-studio-and-retail-pricing.md), [ADR 0008: Cilqe Product Template Wizard & Print Spec Parsing](./0008-cilqe-product-template-wizard-and-print-spec-parsing.md), [ADR 0009: Guided Multimodal AI Mockups via Reference Photos & Print Guides](./0009-guided-multimodal-ai-mockups.md)

## Context

`cilqe-automation` sources blank products directly from supplier catalog APIs (starting with Gelato Product Catalog API v3, which returns `contentAreas: []` on apparel and drinkware) and allows operators to onboard custom blanks into `CilqeProductTemplate` (`services/merchandising`) and `services/creative-studio`. In real-world Print-on-Demand (POD) operations, suppliers frequently omit downloadable PDF/image print placement guides or dielines for newly added, regional, or specialty blanks.

Inspecting the current implementation (`print-profile.ts`, `product-template.ts`, `Step4PrintZonesStudio.tsx`, and `gemini-mockup.adapter.ts`) exposes four structural gaps:

1. **No Print-Spec Provenance or Risk Differentiation:** Once `ProductTemplatePrintZone` records are saved, a supplier-verified PDF guide, an attribute-derived dimension estimate, a baseline category fallback, and a manual operator guess are indistinguishable.
2. **Zero-Guide AI Prompt Mismatch:** `GeminiMockupAdapter.generateGuidedMockup` references `"Print Guides"` in its instructions even when `printGuides.length === 0`, without injecting structured category/placement anatomical rules or an operator-drawn bounding box.
3. **No Visual Calibration Fallback When Guides Are Absent:** When no supplier guide exists in Wizard Step 4, operators can only type raw `widthInches`/`heightInches` numbers and free-text `placementNotes`, with no way to mark printable boundaries or exclusion zones (collar, kangaroo pocket, mug handle, camera cutout) on the product reference photo.
4. **No Cross-Blank Spec Reuse or Risk-Tiered Publish Gate:** Operators must re-upload identical guides across sibling catalog families sharing the same physical blank (e.g., Bella+Canvas 3001), have no standardized way to run physical calibration sample checks, and face no publish guardrail when high-risk geometry/structural blanks (mugs, phone cases, embroidery, AOP cut-and-sew, photobooks) lack verified specs.

## Decision

1. **Shared Pure Print-Spec Risk & Provenance Policy (`@cilqe/domain-primitives/print-spec-policy`):**
   - Centralize `PrintSpecRiskTier` (`'TIER_1_PLATEN' | 'TIER_2_GEOMETRY' | 'TIER_3_STRUCTURAL'`), `PrintSpecProvenance` (`'SUPPLIER_GUIDE' | 'SAMPLE_VERIFIED' | 'MANUFACTURER_SKU_INHERITED' | 'DYNAMIC_DIMENSIONS' | 'VISUAL_CALIBRATED' | 'MANUAL_ESTIMATE' | 'CATEGORY_FALLBACK'`), unverified safe-margin expansion (`1.5x` buffer clamped cleanly within bounds), category/placement anatomical guidance (`getAnatomicalPlacementGuidance`), and publishing eligibility evaluation (`LIVE_READY` | `SAMPLE_ONLY` | `BLOCKED`) in pure zero-I/O TypeScript so `creative-studio`, `merchandising`, and `apps/dashboard` share one deterministic policy.

2. **Normalized Photo-Space Visual Calibration & Ephemeral Synthetic Guides (`services/creative-studio`):**
   - Persist operator-drawn printable rectangles (`NormalizedPrintRegion`) and optional exclusion zones (`PrintExclusionZone[]`) as normalized `[0..1]` coordinates bound to a `referencePhotoId` inside `ProductTemplatePrintZone`.
   - Render annotated synthetic guide overlays server-side via `sharp` inside `services/creative-studio/src/infrastructure/adapters/imaging/` only at mockup render time (never overwriting or mutating stored `ProductReferencePhoto` assets), and branch `GeminiMockupAdapter` prompts cleanly when `printGuides.length === 0`.

3. **Manufacturer-SKU Spec Reuse & Calibration Grid Verification (`services/creative-studio` + `services/merchandising`):**
   - Store optional blank-matching metadata (`category`, `manufacturer`, `manufacturerSku`, `catalogUid`, `blankFamilyKey`) on `creative.print_spec_documents` to power ranked reuse suggestions (`GET /v1/print-specs/suggestions`), filtering out unbranded Gelato sentinel values (`"none"`, `""`, `"n/a"`, `"-1"`).
   - Generate deterministic 300 DPI ruler/crosshair/safe-zone calibration grid test PNGs (`POST /v1/print-specs/calibration-grid`) in `creative-studio`, while persisting empirical `SampleVerificationRecord` audit rows in `merchandising.template_sample_verifications` (strictly respecting `adl/data/database-topology.adl` zero cross-schema foreign-key boundaries).

4. **Risk-Tiered Publishing Eligibility (`INV-PRINT-03`):**
   - Compute `publishingEligibility` (`LIVE_READY` | `SAMPLE_ONLY` | `BLOCKED`) and `unverifiedPrintSpecWarnings[]` across `CilqeProductTemplate`, `ProductOffer`, and `ProductBundle`:
     - `TIER_1_PLATEN` (standard DTG/DTF apparel, totes, flat posters): `LIVE_READY` even when unverified, with expanded safe margins and explicit operator/HITL warnings.
     - `TIER_2_GEOMETRY` (mugs, phone cases, pillows, embroidery, uncategorized): capped at `SAMPLE_ONLY` until backed by `SUPPLIER_GUIDE`, `SAMPLE_VERIFIED`, `MANUFACTURER_SKU_INHERITED`, or an audited `admin` override.
     - `TIER_3_STRUCTURAL` (AOP cut-and-sew, hardcover photobooks, die-cut packaging, calendars): `BLOCKED` from `READY_FOR_REVIEW` and live publishing until `SUPPLIER_GUIDE` or `SAMPLE_VERIFIED` is present.

## Alternatives Considered

- **Option A — Hard-Block All Products Missing a Supplier PDF Guide:** Rejected because headless catalog APIs (including Gelato Catalog v3) omit downloadable templates for most standard DTG apparel and posters, which safely render via platen defaults and visual calibration.
- **Option B — Allow Unguarded Free-Text Manual Dimensions Across All Categories:** Rejected because guessing print boundaries on geometry-sensitive or structural blanks (mugs, phone cases, embroidery, AOP cut-and-sew) causes high defect rates, clipped typography, and chargebacks.
- **Option C — Cross-Schema Foreign Keys Between `merchandising.product_templates` and `creative.print_spec_documents`:** Rejected because `adl/data/database-topology.adl` strictly prohibits cross-schema foreign keys or SQL joins between bounded contexts.

## Consequences & Guardrails

- **No ADL Topology Changes Required:** Zero new services, DB schemas, provider ACLs, or shared packages are introduced; existing `adl/system.adl` and `adl/data/database-topology.adl` remain valid and unchanged.
- **Clean Architecture & Parity (`pnpm arch:check`):** `@cilqe/domain-primitives/print-spec-policy` MUST remain pure zero-I/O TypeScript so Next.js client components and backend services share identical classification and eligibility logic; `sharp` synthetic overlay and calibration grid rendering MUST stay confined to `services/creative-studio/src/infrastructure/adapters/imaging/`.
- **Backwards Compatibility:** Existing `ProductTemplatePrintZone`, `PrintSpecDocument`, `ProductOffer`, and `ProductBundle` records rehydrate cleanly with deterministic provenance/risk defaults and zero breaking schema migrations.
