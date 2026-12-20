# Principal PM Discovery, Critique & Metrics Frameworks

Operational frameworks for product strategy, assumption testing, objective UX critique, and commercial/operator measurement in `cilqe-automation`.

---

## 1. Strategic Discovery & Alignment Frameworks

### A. Working Backwards PR-FAQ (For Major Bets & Pivots)
Before committing engineering cycles to a major capability, write:
1. **1-Page Press Release (Customer-Facing):**
   - Headline & subhead stating the concrete user outcome in plain language (zero jargon).
   - Opening paragraph: who benefits, what launches, and what measurable problem disappears.
   - Problem paragraph: status quo pain (e.g., slow blank setup, unverified print zones, margin leakage, mockup trust drop-off).
   - Solution paragraph: how the workflow works end-to-end.
   - Operator/customer quote + realistic CTA.
2. **External FAQ:** Hard questions a buyer or POD operator asks (pricing, accuracy, turnaround, edge cases, learning curve).
3. **Internal FAQ:** Hard questions leadership and engineering ask:
   - Unit economics & margin waterfall impact?
   - Supplier/API failure modes, rate limits, and `PROVIDER_MODE=mock` fallback?
   - Ongoing HITL human review load & operational bottleneck risk?
   - IP/trademark, brand-safety, and compliance exposure?
   - Explicit **Non-Goals** and **Kill / Rollback Criteria**?

### B. Opportunity Solution Tree (OST)
Anchor discovery to outcomes rather than feature wish-lists:
```text
Desired Outcome (Measurable business or operator metric)
 └── Opportunity (Evidence-backed pain point or unmet need — NOT a feature)
      ├── Solution A (Divergent approach 1)
      ├── Solution B (Divergent approach 2)
      └── Solution C (Divergent approach 3)
           └── Assumption Test (Fast prototype, sample run, fake-door, or shadow check)
```
**Principal PM Discipline:** Refuse to lock Solution A until at least 2–3 distinct solution paths are compared on desirability, feasibility, manufacturability, and maintenance cost.

### C. 5-Risk Assumption Mapping (POD-Extended)
Evaluate every proposal across 5 risks before writing production specs:
1. **Value Risk:** Will buyers pay more or operators finish faster with fewer errors?
2. **Usability Risk:** Can a busy operator complete the task accurately on the first try without tribal knowledge?
3. **Feasibility Risk:** Can our stack (Fastify, Temporal, Drizzle, Next.js, Sharp/AI providers, Gelato/Shopify APIs) deliver reliably within latency/cost budgets?
4. **Business Viability Risk:** Does it clear our `35%` gross margin floor (`INV-MERCH-02`), overhead, legal/IP rules, and brand voice?
5. **Manufacturability & Fulfillment Risk (POD-Specific):** Can a real physical print facility reproduce what the mockup promises (300+ DPI, bleed, alpha transparency, color shift, sample fit, seasonal lead times)?

---

## 2. Prioritization & Trade-Off Rigor

Rank candidate initiatives using **Expected Economic / Error-Reduction Impact ÷ (Build Effort + Ongoing Operational Burden)**:
- Always include **ongoing HITL review minutes**, **supplier catalog maintenance**, and **reverse-logistics exposure** in the denominator—not just engineering story points.
- State **Explicit Non-Goals** (what you are deliberately *not* building in this phase).
- State **Kill / Rollback Criteria** (e.g., *"If AI lifestyle mockup defect/rejection rate exceeds 25% after 50 reviewed drafts, pause auto-staging and revert to `STUDIO_2D` primary"*).

---

## 3. Structured UX/UI Critique Rubric (6 Dimensions, 1–5)

Critique objectively against user goals, mental models, and invariants—never subjective aesthetic preference ("I like/dislike this color").

| Dimension | 1 (Critical Defect) | 3 (Acceptable Baseline) | 5 (Principal Bar) |
| :--- | :--- | :--- | :--- |
| **1. Goal Clarity & IA** | Primary action buried; operator guesses next step | Clear page purpose & nav; minor hierarchy friction | Core decision path scannable in <3s; crisp progressive disclosure |
| **2. Cognitive Load** | All inputs/options dumped at once (Hick's Law violation) | Grouped sections; occasional jargon or long forms | Minimal steps, smart defaults, presets, zero redundant entry |
| **3. POD Domain Fidelity** | Allows `<300` DPI, unverified `TIER_3`, or `<35%` margin through | Enforces core checks on submit | Instant poke-yoke pre-flight, explicit provenance, worst-case margin receipt |
| **4. Visual & Color Ergonomics** | Pure black/white mockup backdrop; flat uncalibrated overlays | Clean layout; adequate readability | Neutral mid-gray canvas, photoreal fidelity, multi-angle zoom, clear guides |
| **5. Accessibility (WCAG 2.2 AA)** | Drag-only controls, tiny targets, color-only status | Keyboard navigable on primary flow | Full numeric alternatives (`2.5.7`), `>=24px` targets (`2.5.8`), unobscured focus (`2.4.11`) |
| **6. Edge & Failure States** | Blank screens, silent errors, stale-version overwrites | Basic loading/error text | Explicit empty/loading/partial/stale/mock states with safe recovery actions |

**Critique Output Template:**
1. **Context & Primary Task** (who, goal, pipeline stage).
2. **Scorecard Table** (6 dimensions, score 1–5, 1-line evidence each).
3. **Prioritized Findings** (`P0` invariant/money/accessibility blocker, `P1` high-friction/conversion drag, `P2` polish).
4. **Concrete Recommendations** mapped to UX principles and measurable impact.

---

## 4. Metrics Architecture (North Star + HEART + AARRR + Guardrails)

Never ship a primary metric without an explicit **anti-gaming guardrail**.

### A. Operator Control Plane (`apps/dashboard` / Pipeline A & B)
- **Candidate North Star:** *Weekly Publish-Ready Catalog Velocity* — distinct `ProductOffer` / `ProductBundle` items clearing print pre-flight, margin floor (`>= 35%`), and HITL approval with zero post-publish defect rollbacks.
- **HEART Framework:**
  - **Happiness:** Operator rework rate & CSAT / friction flags per launch.
  - **Engagement:** `CilqeProductTemplate` reuse rate across new offers/bundles.
  - **Adoption:** % of active offers using `PHOTOREAL_READY` calibrated blanks vs. `SVG_FALLBACK`.
  - **Retention:** Active repeat usage of visual calibration & bundle workflows.
  - **Task Success:** First-pass artwork pre-flight pass rate; median Time-to-Publish (`DRAFT` -> `READY_FOR_REVIEW`).
- **Mandatory Guardrails:**
  - HITL rubber-stamp flag: approval rate **> 98%** or median dwell **< 5s** (signals fatigue or noisy queue).
  - Post-publish misprint / mockup-mismatch defect rate.
  - Frequency of `admin` provenance overrides on `TIER_2_GEOMETRY` blanks.
  - Share of drafts blocked/returned by `INV-MERCH-02` margin floor.

### B. Storefront & Commercial (Shopify / Campaigns)
- **AARRR & Unit Economics:**
  - **Activation / Conversion:** PDP -> Add-to-Cart -> Checkout completion (segmented by mockup tier: flat vs. studio 2D vs. AI lifestyle).
  - **Revenue / AOV:** Average Order Value; bundle share of total orders; spend-threshold hit rate.
  - **Margin:** Net Contribution Margin per Order after base cost, shipping, payment fees, returns, and CAC.
  - **Retention / Referral:** 60/90-day repeat purchase rate, email/SMS opt-in capture, LTV:CAC ratio.
- **Mandatory Guardrails:**
  - Return/refund rate split by root cause (**sizing error** vs. **misprint/defect** vs. **transit damage** vs. **buyer remorse**).
  - Late-delivery rate vs. promised seasonal cutoff dates.
  - Discount erosion (% revenue lost to promo codes pushing net margin below floor).

---

## 5. Pre-Spec Handoff Checklist (Into `spec-author`)

Before handing a decision off to [spec-author](../../spec-author/SKILL.md) to write `specs/features/<NNN>-<slug>/spec.md`:
- [ ] Target outcome, primary metric, and guardrail metric(s) defined.
- [ ] All 5 risks assessed (including POD Manufacturability & Fulfillment).
- [ ] Explicit **Non-Goals** and **Kill / Rollback Criteria** documented.
- [ ] Unit-economics impact verified against `INV-MERCH-02` (`>= 3500` bps) and lead-time rules (`INV-MERCH-01`).
- [ ] All UI states enumerated: happy path, empty, loading/async, partial success, stale `ReviewVersion`, error recovery, and `PROVIDER_MODE=mock`.
- [ ] WCAG 2.2 AA requirements captured (`2.5.7` drag alternatives, `2.5.8` target sizes, `2.4.11` focus not obscured, `3.3.7` redundant entry, color independence).
- [ ] Terminology matches [glossary.md](../../../../specs/domain/glossary.md) (or explicit glossary additions listed).
