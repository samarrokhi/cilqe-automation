# UX/UI Heuristics & Design Patterns for POD Platforms

Playbook for designing and critiquing `cilqe-automation` operator workflows (`apps/dashboard`), creative studios, pricing calculators, HITL review queues, and Shopify storefronts.

---

## 1. Operator Studio & Multi-Step Wizard Ergonomics

A POD configurator is a high-constraint print-production tool disguised as a commerce workflow. Ground decisions in Nielsen's Usability Heuristics:

- **Progressive Disclosure & Hick's Law:** Never dump blank sourcing, variant selection, copy, size guides, print-zone calibration, and publish gates onto one overwhelming screen. Use a numbered sequential stepper (e.g., Supplier -> Details -> Size Guide -> Print Zones -> Review/Publish) with **non-linear jump-back** to any completed/validated step.
- **Visibility of System Status (Heuristic #1):** Every async boundary—catalog hydration, live price quote fetches, Temporal `MockupRenderJob` execution (`PENDING` | `RUNNING` | `COMPLETED` | `PARTIAL_SUCCESS` | `FAILED`), and sample verification—must surface clear inline progress, elapsed state, and actionable recovery. Never leave an operator staring at an unexplained spinner or silent failure.
- **Match Between System & Real World (Heuristic #2):** Use POD operator vocabulary from [glossary.md](../../../../specs/domain/glossary.md) (`Blank Family`, `Print Zone`, `Safe Margin`, `Gross Margin Floor`, `Publishing Eligibility`), never raw DB columns, enum internals, or supplier API jargon.
- **Error Prevention / Poke-Yoke (Heuristic #5):**
  - Run instant client-side pre-flight checks on upload (`>= 300` DPI, PNG alpha channel for DTG, aspect ratio, file size) before server submission.
  - Validate fields inline on blur; suppress aggressive red error chrome before a field is touched.
  - Separate **soft non-blocking warnings** (`TIER_1_PLATEN` expanded margin) from **hard policy gates** (`TIER_2_GEOMETRY` capped at `SAMPLE_ONLY`, `TIER_3_STRUCTURAL` `BLOCKED`).
- **Contextual Floating Toolbars & Direct Manipulation:** On print-zone/artwork canvases, surface scaling, alignment, anchor (`TOP_CENTER`, `CENTER`, `BOTTOM_CENTER`, `FULL_WRAP`), and exclusion controls close to the selected object rather than buried in distant accordions.

---

## 2. Color Accuracy & Mockup Viewport Standards

The preview is the trust anchor for both operators and end buyers:

1. **Neutral Mid-Gray Preview Canvas:** Even inside a dark-slate operator control plane (`bg-slate-900`), frame product mockup previews on a **neutral mid-gray canvas** (`#E5E7EB` light neutral or `#374151` dark neutral). Pure `#000000` or `#FFFFFF` backdrops trigger simultaneous contrast distortion and skew perceived ink saturation and fabric hue.
2. **Photoreal Fidelity Over Flat Overlays:** Show realistic fabric texture, heathering, seams, collars, and ink blending (`STUDIO_2D` displacement + `AI_LIFESTYLE` contexts). Clearly label fallback states (`SVG_FALLBACK` vs. `PHOTOREAL_READY`) so operators never confuse a placeholder silhouette with a publish-ready photo.
3. **Explicit Print Guides & Exclusion Zones:** Render trim, bleed, and safe-zone overlays clearly (using dashed vs. solid strokes, not color alone) alongside exclusion regions (collars, pockets, seams, mug handles, camera cutouts).
4. **Multi-Angle Inspection & Lightbox:** Provide instant switching across `front`, `back`, `sleeve_left`, `sleeve_right`, and detail zoom via a full-resolution lightbox (`MockupLightbox`) so operators can catch artifact edges or pixelation before approval.
5. **Storefront Funnel Carry-Through:** On customer-facing Shopify flows, carry the **exact custom/variant mockup thumbnail** dynamically through PDP -> Slide-out Cart -> Checkout Line Item -> Order Confirmation. Showing a generic blank thumbnail at checkout induces buyer doubt and cart abandonment.

---

## 3. Reactive Pricing & Margin Calculator UX

Pricing calculators are high-stakes commercial decision engines:

- **Immediate Feedback (<100ms local math):** Updating retail price, shipping, or bundle composition should recalculate margin immediately; use subtle inline shimmer (not full-screen blocking loaders) while fetching live TTL-cached supplier quotes.
- **Sticky "Receipt" Breakdown:** Display an itemized, persistent summary showing:
  - Base Manufacturing Cost (explicitly highlighting the **worst-case variant** on offers/bundles)
  - Estimated Shipping
  - Channel / Payment Fees (`2.9% + $0.30` default)
  - Net Profit & Gross Margin (`%` and `bps`)
  - Explicit **Pass / Below Floor** badge against `INV-MERCH-02` (`>= 35%` / `3500` bps)
- **Preset Strategies Against Calculator Fatigue:** Offer one-click strategy presets (`UNIFORM` vs. `PER_VARIANT`, target margin presets such as `35% floor`, `45% target`, `55% premium`) so operators adjust from a safe baseline rather than guessing numbers.

---

## 4. HITL Review Queue & Anti-Rubber-Stamping Patterns

High-volume approval queues fail in two directions: **automation fatigue** (dangerous rubber-stamping) and **review bottlenecks**. Apply enterprise HITL patterns:

```text
+-----------------------------------------------------------------------+
| [Search / Filter] [Risk: High/Tier 3 v] [Status: Pending v] [Bulk v]  |
+---------------------------+-------------------------------------------+
| QUEUE LIST (Master)       | DECISION WORKSPACE (Detail)               |
|                           |                                           |
| [HIGH] Offer #402 (T2)    | Context: Provenance & Margin Rationale    |
| [MED]  Bundle #118 (36%)  | [Mockup Preview]  |  [Raw Print File/Diff]|
| [LOW]  Tee #405 (Ready)   |                                           |
|                           | Version Lock: v3 (sha256: ab12...)        |
| (j/k keyboard navigation) | [Reject + Reason] [Edit & Approve] [Appr] |
+---------------------------+-------------------------------------------+
```

1. **Confidence & Exception-First Triage:** Do not sort strictly FIFO. Prioritize by **Risk Tier (`TIER_3`/`TIER_2`), margin anomaly, provenance warning, blast radius, or SLA expiry** so high-consequence items get the freshest attention.
2. **Side-by-Side Visual & Payload Diff:** Never ask humans to approve blind. Pair rendered `MockupAsset` previews with raw print-file/placement specs and exact `Original -> Proposed` diffs (copy, pricing, variants, placements).
3. **Inline "Edit & Approve":** Avoid forcing full reject-and-resubmit cycles for minor copy or pricing fixes. Support in-place editing that atomically bumps `ReviewVersion` (`INV-HITL-02`) before recording approval.
4. **Structured Rejection Reason Codes:** Require a fast, structured reason selector on reject (e.g., *Low DPI / Blurry*, *Unsafe Margin*, *Misaligned Print Zone*, *IP/Trademark Risk*, *Copy/Brand Voice*) to power continuous upstream tuning.
5. **Stale Version Protection & Safety Ceilings:** Visually lock/badge stale `ReviewItem` rows if upstream data changed (`Source modified — re-evaluating`). Never allow silent stale approvals (`INV-HITL-01`). Require explicit confirmation before bulk-approving large batches (e.g., > 25–50 items).
6. **Immutable Audit Trail:** Record reviewer identity, role (`operator`/`admin`), exact `(reviewId, version, contentHash)`, timestamp, and decision rationale.
7. **Anti-Rubber-Stamping Telemetry:** Flag approval rates **> 98%** or median review dwell times **< 5 seconds** as a UX/threshold smell requiring better exception filtering—never celebrate rubber-stamping as efficiency.

---

## 5. WCAG 2.2 Level AA Checklist for POD & SaaS Operator UIs

| Criterion | Level | Concrete POD / Dashboard Requirement |
| :--- | :---: | :--- |
| **2.5.8 Target Size (Minimum)** | AA | All dense swatch buttons, table icon actions, stepper dots, and slider handles must provide >= **`24 x 24` CSS px** interactive hitboxes (via padding swells if visually smaller). |
| **2.5.7 Dragging Movements** | AA | Every drag gesture (visual print-zone rectangle calibration, artwork repositioning, pricing sliders) MUST have a **single-pointer / keyboard numeric alternative** (`x`, `y`, `width`, `height`, `scale`, `<input type="number">`). |
| **2.4.11 Focus Not Obscured** | AA | Sticky headers, bottom action bars, chat widgets, and toast notifications must never completely hide keyboard-focused inputs or buttons (`scroll-padding-top` / `scroll-padding-bottom`). |
| **3.3.7 Redundant Entry** | A | Auto-populate previously entered metadata (market, currency, family title, brand copy) across multi-step wizards instead of asking operators to re-type it. |
| **3.2.6 Consistent Help** | A | Keep glossary tooltips, risk-tier legends, and help links in the **same relative DOM & visual position** across all wizard steps and workbenches. |
| **3.3.8 Accessible Authentication** | AA | Keep login compatible with password managers, passkeys, and pasteable MFA/OTP codes (`autocomplete="one-time-code"`); avoid cognitive puzzle tests. |
| **Color Independence (1.4.1)** | A | Never encode margin pass/fail, `PrintSpecRiskTier`, or print-zone overlays by color alone—pair with icons, text badges, or solid/dashed stroke patterns. |
