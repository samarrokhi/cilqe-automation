# System-Wide Domain Invariants

These non-negotiable business laws apply across all services, Temporal workflows, and UI surfaces. Violations are treated as P0 defects.

## 1. Human-in-the-Loop (HITL) Approval Law
- **INV-HITL-01:** No `ProductDraft` may sync to Shopify and no `CampaignPackage` may publish to Website, LinkedIn, or Instagram without a persisted `APPROVED` `ReviewDecision` bound to the exact `(reviewId, version, contentHash)`.
- **INV-HITL-02:** Editing copy, artwork, or placement on a `ReviewItem` increments `ReviewVersion` and invalidates any prior approval.
- **INV-HITL-03:** Slack interactive payloads must verify the Slack signing secret, acknowledge within 3 seconds, enforce reviewer RBAC, and ignore stale `version` clicks idempotently.

## 2. Print Production Readiness Law
- **INV-PRINT-01:** Print-ready artwork MUST meet or exceed **300 DPI** at the physical dimensions of its target `PrintArea` (`requiredWidthPx = widthInches * dpi`).
- **INV-PRINT-02:** Print placement coordinates (`x`, `y`, `width`, `height`) must stay within declared trim/bleed bounds and respect safe-zone margins.

## 3. Merchandising Lead-Time & Margin Law
- **INV-MERCH-01:** Calendar-driven `CampaignPackage` schedules must account for **POD production + carrier transit lead time** before the target `MerchandisingEvent` date so customers receive orders on time.
- **INV-MERCH-02:** Promotional `BundleProposal` pricing must respect minimum gross-margin floors defined in `brand-playbook.md` (accounting for Gelato base cost + shipping + channel fees).

## 4. External Provider Safety & Idempotency Law
- **INV-SAFE-01:** All external provider adapters (Shopify, Gelato, Slack, LinkedIn, Instagram) MUST read `PROVIDER_MODE` (`mock` | `sandbox` | `live`, default `mock`) and `DRY_RUN_PUBLISH` (`true` by default outside explicit live confirmation).
- **INV-SAFE-02:** Every mutating external request (order creation, product sync, social post, Slack update) MUST carry a deterministic idempotency key derived from domain ID + version.
