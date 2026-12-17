# System-Wide Domain Invariants

These non-negotiable business laws apply across all services, Temporal workflows, and UI surfaces. Violations are treated as P0 defects.

## 1. Human-in-the-Loop (HITL) Approval Law
- **INV-HITL-01:** No `ProductDraft` may sync to Shopify and no `CampaignPackage` may publish to Website, LinkedIn, or Instagram without a persisted `APPROVED` `ReviewDecision` bound to the exact `(reviewId, version, contentHash)`.
- **INV-HITL-02:** Editing copy, artwork, or placement on a `ReviewItem` increments `ReviewVersion` and invalidates any prior approval.
- **INV-HITL-03:** Slack interactive payloads must verify the Slack signing secret, acknowledge within 3 seconds, enforce reviewer RBAC, and ignore stale `version` clicks idempotently.

## 2. Print Production & Creative Asset Law
- **INV-PRINT-01:** Print-ready artwork MUST meet or exceed **300 DPI** at the physical dimensions of its target `PrintProfile` / `PrintArea` (`requiredWidthPx = widthInches * dpi`), whether checked against baseline category profiles on upload or a dynamically resolved per-Offer / per-Bundle-Item `PrintProfile` on mockup job submission.
- **INV-PRINT-02:** Print placement coordinates (`x`, `y`, `width`, `height`, `scale`) must stay within declared trim/bleed bounds and respect safe-zone margins, and DTG apparel placements MUST carry an alpha channel.
- **INV-PRINT-03:** Every `ProductTemplatePrintZone` MUST carry a deterministic `PrintSpecRiskTier` and `PrintSpecProvenance`. Unverified `TIER_1_PLATEN` zones MUST apply expanded safe margins and emit a non-blocking warning; unverified `TIER_2_GEOMETRY` zones MUST remain capped at `SAMPLE_ONLY` until backed by `SUPPLIER_GUIDE`, `SAMPLE_VERIFIED`, `MANUFACTURER_SKU_INHERITED`, or an audited `admin` override; unverified `TIER_3_STRUCTURAL` zones MUST be `BLOCKED` from `READY_FOR_REVIEW` and live publishing until `SUPPLIER_GUIDE` or `SAMPLE_VERIFIED` is present. Manual dimension edits after sample verification MUST demote provenance and re-evaluate `PublishingEligibility`.
- **INV-CREATIVE-01:** `ArtworkPackage` and `MockupAsset` objects stored in MinIO/S3 MUST be content-addressed by SHA-256 `contentHash` and treated as immutable; editing variants, supplier base costs, retail pricing, or creative bindings on a `READY_FOR_REVIEW` `ProductOffer` or `ProductBundle` MUST reset its status back to `DRAFT`.

## 3. Merchandising Lead-Time & Margin Law
- **INV-MERCH-01:** Calendar-driven `CampaignPackage` schedules must account for **POD production + carrier transit lead time** before the target `MerchandisingEvent` date so customers receive orders on time.
- **INV-MERCH-02:** `ProductOffer`, `ProductBundle`, and promotional `BundleProposal` retail pricing MUST satisfy minimum gross-margin floors defined in `brand-playbook.md` (default `3500` bps / `35%`, accounting for Gelato base cost + estimated shipping + channel fees) before transitioning to `READY_FOR_REVIEW` or bundle approval.

## 4. External Provider Safety & Idempotency Law
- **INV-SAFE-01:** All external provider adapters (Shopify, Gelato, Gemini `@google/genai`, Slack, LinkedIn, Instagram) MUST read `PROVIDER_MODE` (`mock` | `sandbox` | `live`, default `mock`) and `DRY_RUN_PUBLISH` (`true` by default outside explicit live opt-in).
- **INV-SAFE-02:** Every provider-facing ingestion, mutation, storage write, and integration event MUST carry a deterministic **provider-namespaced** idempotency key (`cilqe:{provider}:{operation}:{entityId}:v{version}`) and enforce `UNIQUE (provider, idempotency_key)` / row-level concurrency guards so retries or multi-provider ID overlaps never duplicate state.

## 5. Authentication & RBAC Law
- **INV-AUTH-01:** All operator-facing and mutating microservice endpoints (excluding `/health` and public auth endpoints) MUST verify a short-lived signed internal JWT via `@cilqe/auth`. Raw client headers (`X-Actor-Id`, `X-Actor-Roles`) MUST NEVER be trusted as identity.
- **INV-AUTH-02:** Public self-registration MUST remain disabled by default; every HITL approval (Dashboard or Slack) MUST resolve to an active `OperatorIdentity` holding `operator` or `admin` role.
