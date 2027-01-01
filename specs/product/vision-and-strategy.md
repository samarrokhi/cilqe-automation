# Cilqe Product Vision, Strategy & Status Quo Audit

- **Status:** Active Strategy Baseline
- **As Of:** January 2027 (Pre-M1 Launch)
- **Owner:** Product / Founder (Behnaz Kamali)
- **Related Docs:** [business-plan-reference.md](./business-plan-reference.md), [mvp-roadmap.md](./mvp-roadmap.md), [brand-playbook.md](../domain/brand-playbook.md), [glossary.md](../domain/glossary.md), [invariants.md](../domain/invariants.md)

---

## 1. Product Vision (18–24 Months)

> **Vision Statement:**
> **Make Cilqe DACH's design-led, zero-inventory Corporate Gifting & Personal Lifestyle Platform — turning any company logo or curated design into tax-optimized (`€50 net` / `€60 gross`), GPSR-compliant, photoreal gift boxes delivered across Europe in 3–5 days, with MOQ=1 and zero storage fees.**

### Strategic Shift vs. Legacy Repository Framing
The codebase began as a general-purpose, single-product, English/USD POD automation studio. Aligning with the Berlin/DACH business plan clarifies three core shifts:
1. **Multi-item curated gift boxes** (`Entry €35`, `Core €50 net`, `Premium €75–€79`) are the flagship commercial unit — not isolated single tees.
2. **B2B corporate gifting & HR onboarding** (compliant with `§ 4`/`§ 8 EStG` and `R 19.6 LStR`, fed by a direct-mail sample kit funnel) is the primary profit engine, complemented by B2C gifting and unboxing QR crossover.
3. **Disciplined buy-vs-build:** Buy/integrate off-the-shelf SaaS (`Billbee ERP`, `Pipedrive CRM`, `Zendesk`) within the €5,300 IT setup budget; reserve custom engineering for Cilqe's unfair advantage (photoreal client-logo mockups, print-truth governance, tax-capped bundle economics, and HITL quality).

---

## 2. Competitive Positioning vs. DACH Incumbents

| Competitor | Model & MOQ | Price Range | Competitor Vulnerability | Cilqe Unfair Advantage |
| :--- | :--- | :--- | :--- | :--- |
| **GIVEAJOY** | B2C & B2B · MOQ 1 | €30 – €80 | High inventory lock-up & regional limits | Zero warehouse lock-up via EU POD nodes |
| **Giftspatch** | B2C & B2B · MOQ 1 | €19.90 – €79.90 | Primarily perishable food & snacks | Design-led, lasting organic apparel & desk goods |
| **MIJO Brand** | B2B Only · MOQ 25+ | €40 – €90 | High MOQ blocks B2C & micro-SMEs | **MOQ = 1 Unit** across B2C & SME onboarding |
| **Coral & Clay** | B2C & B2B · MOQ 1 | €35 – €100 | Cross-border NL shipping slows transit | Local DACH fulfillment (2–4 day domestic DHL) |
| **HeyBico / Moodja** | B2B Only · MOQ 25+ | €50 – €120 | Recurring monthly pallet storage fees | **Zero storage fees**; on-demand production |
| **Giffits / Brandible** | Legacy Catalog | Variable | Slow catalog updates & brute-force SEO | Modern pSEO/GEO + photoreal AI mockup speed |

### Already-Built Technical Moat
Most €50k/yr POD brands run on flat PNG templates and manual QA spreadsheets. Cilqe already owns three durable moats:
1. **Print-Truth Governance (`INV-PRINT-01..03`):** Risk-tiered print-spec provenance (`TIER_1_PLATEN` / `TIER_2_GEOMETRY` / `TIER_3_STRUCTURAL`), automated PDF/image print-spec parsing, visual calibration, 300 DPI calibration grids, and empirical sample verification ledger.
2. **Photoreal, Pattern-Safe Creative Studio (Specs 006–012):** Deterministic Sharp 2D print geometry separated from AI relighting/lifestyle (Gemini / OpenRouter + optional Modal Vision worker), textile/heather/contrast-trim preservation.
3. **Version-Locked, Anti-Rubber-Stamp HITL (`INV-HITL-01..03`):** Content-hashed `ProductDraft`s, monotonic `ReviewVersion`, structured `RejectionReasonCode`s, dwell telemetry, and WCAG 2.2 AA review workbench.

---

## 3. Product Status Quo Snapshot (as of Jan 2027)

- **Repository Footprint:** 7 microservices (`identity`, `catalog-templates`, `creative-studio`, `merchandising`, `staging-hitl`, `commerce`, `workflows`), 5 shared packages, Next.js 16 operator dashboard (`apps/dashboard`).
- **Specs & Ledger:** Feature Specs `001–013` (001 superseded by 005/ADR 0006), ADRs `0001–0014`, Platform Specs `0001–0002` complete; **17 Beads epics / 104 issues closed (`0` open)**. All external providers default safely to `PROVIDER_MODE=mock` and `DRY_RUN_PUBLISH=true`.
- **Pipeline A Coverage:** Built from live Gelato Catalog v3 sourcing → `CilqeProductTemplate` wizard → 300+ DPI artwork pre-flight → hybrid 2D/AI mockups → margin-guarded Offers/Bundles → `/reviews` HITL → Shopify `DRAFT` (mock E2E complete).
- **Not Yet Built:** Real order fulfillment (`orders/paid` → Gelato Orders v4 / Billbee), Shopify Bundle publishing (`productBundleCreate`), DACH tax caps (`INV-TAX-01`), EU GPSR / VerpackG metafields, Express Client-Logo sample flow, Printify failover, Slack HITL, and Pipeline B omnichannel campaigns.

### Dashboard UX/UI Critique Scorecard (6 Dimensions, 1–5)

| Dimension | Score | Evidence |
| :--- | :---: | :--- |
| **1. Goal Clarity & IA** | **4.2 / 5** | Clean Slow Loop (`Product Templates`) / Fast Loop (`Offers & Bundles`) / Governance (`Reviews`) hierarchy + `Cmd+K`; gap: `Bundles` lacks a `"Prepare Shopify Listing"` CTA. |
| **2. Cognitive Load** | **3.5 / 5** | 5-step wizard and `/reviews` are crisp; `OfferDetailClient.tsx` (`3,224` LOC) and `BundleDetailClient.tsx` (`1,770` LOC) remain dense client monoliths with manual shipping & copy inputs. |
| **3. POD Domain Fidelity** | **4.6 / 5** | Best-in-class 300+ DPI pre-flight, DTG alpha checks, `TIER_1/2/3` gates, calibration grid download, worst-case margin receipt. Missing: packaging BOM, 15% royalty, return reserve, break-even CAC, tax ceilings. |
| **4. Visual & Color Ergonomics** | **4.8 / 5** | Neutral mid-gray `.cilqe-mockup-canvas` (`#374151` / `#E5E7EB`) decoupled from all 4 themes + light/dark modes, `ImageZoom`, `ImageComparison` slider. |
| **5. Accessibility (WCAG 2.2 AA)** | **4.5 / 5** | Automated `@axe-core/playwright` (`wcag22aa`), `>=24×24` px targets (`2.5.8`), range slider alternative (`2.5.7`), sticky decision bar scroll padding (`2.4.11`), non-color-only badges. Extend scans to `/offers/[id]` & `/bundles/[id]`. |
| **6. Edge & Failure States** | **4.0 / 5** | Strong stale-version (`409`), idempotency, mock/dry-run banners, partial mockup states. Gap: silent `0`-image Shopify publish in sandbox/live mode without `mockupDataUrls` hydration. |

---

## 4. 5-Risk Assessment & Verified Implementation Gaps

| Risk | Rating | Verified Evidence from Specs, Code & Business Plan |
| :--- | :---: | :--- |
| **1. Value Risk** | **Medium-High** | Pipeline A stops at Shopify `DRAFT`. `ProductBundle` (flagship €35/€50/€75 gift-box unit) has no Shopify publish path. Zero real market demand or HR sample conversion data collected yet. |
| **2. Usability Risk** | **Low-Medium** | Platform Spec `0002` delivered strong ergonomics across `/reviews`, tables, and wizard. Heavy monoliths persist in `OfferDetailClient.tsx` (`3,224` LOC) and `BundleDetailClient.tsx` (`1,770` LOC). |
| **3. Feasibility Risk** *(Concrete Code Gap)* | **Medium** | **Spec 013 live-sandbox gap:** `PublishToShopifyUseCase` in [commerce.use-cases.ts](../../services/commerce/src/application/use-cases/commerce.use-cases.ts) executes synchronously instead of starting `shopifyPublishWorkflow`; [worker.ts](../../services/workflows/src/worker.ts) does not register `TASK_QUEUES.COMMERCE_PUBLISH`; [ReviewsQueueClient.tsx](../../apps/dashboard/src/app/reviews/ReviewsQueueClient.tsx) posts to `/api/commerce/shopify/publish` **without** `mockupDataUrls` — so sandbox/live dashboard publishes currently upload **`0` images**. Additionally, Gelato Orders API v4 requires publicly reachable signed print-file URLs rather than private `http://minio:9000`. |
| **4. Business Viability Risk** | **High** | [pricing-margin.ts](../../services/merchandising/src/domain/entities/pricing-margin.ts) lacks packaging/collateral BOM, 15% designer royalty, pass-through shipping mode, return reserves, and statutory German tax ceilings (`€50.00 net` / `€60.00 gross`). Premium Tier (€75) nets `33.6%` post-royalty (< `INV-MERCH-02` `35%`). Paid B2C CPA (`€24–€28`) exceeds single Entry/Core order profit unless AOV rises or unboxing QR converts B2B accounts. |
| **5. Manufacturability & Fulfillment Risk** | **Medium** | **Unified rigid gift box paradox:** Gelato/Printify cannot API-pack apparel + tech + flask + custom rigid box + foam + QR card into one parcel at MOQ=1. Requires splitting fulfillment into `DIRECT_POD` vs. `HYBRID_KITTING` (Berlin studio/micro-3PL + Billbee/DHL Business). Qi wireless electronics trigger **ElektroG/WEEE/CE** — defer electronics for M1–M3. **EU GPSR & VerpackG LUCID** are mandatory launch gates in Germany. |

---

## 5. Opportunity Solution Tree (OST)

```text
DESIRED OUTCOME: Profitable Recurring B2B Gift Boxes & Live-Fulfilled Catalog Velocity
  (36–72 boxes/mo by M6; >=38% post-royalty net margin; 0 tax-cap / GPSR breaches; <2% misprints)
│
├── Opportunity 1: Pipeline A cannot generate revenue or verify real DACH demand
│    ├── Sol 1A (Selected — MVP 0): Minimal Spec 013 BFF mockup-upload bridge + manual
│    │     concierge ops (Shopify Bundles app, Billbee/DHL, manual Gelato) to ship M1–M2
│    ├── Sol 1B (Deferred): Build full Temporal fulfillment + Printify + ERP before Order #1
│    └── Assumption Test: First 3 physical Gelato samples + 150 letters -> 15+ sample requests
│
├── Opportunity 2: Manual fulfillment & sample kits steal founder hours past ~30 boxes/mo
│    ├── Sol 2A (Selected — MVP 1): Slim Spec 014 (Gelato v4 + Billbee webhook) + Spec 015
│    │     (Express Client-Logo Drop-In Sample Flow + QR/Pipedrive + DACH Tax/GPSR guardrails)
│    ├── Sol 2B: Hire operations contractor early (erodes Y1 cash buffer)
│    └── Assumption Test: Cut sample kit creation from ~30 min/kit to <5 min/kit
│
├── Opportunity 3: Gift-box scale, organic DACH discovery & supplier resilience
│    ├── Sol 3A (Selected — MVP 2): Spec 016 (Shopify productBundleCreate + DE/EN L1 AI copy
│    │     & pSEO/GEO) + Spec 017 (Printify failover + AI eval/cost ledger + Royalty report)
│    ├── Sol 3B: Paid B2C ads on single €35 Entry boxes (REJECTED — negative first-order CPA)
│    └── Assumption Test: Manual German landing pages prove >=5 organic sample leads/mo
│
└── Opportunity 4: Recurring HR milestone volume & team collaboration (M10+ / Y2)
     ├── Sol 4A (Selected — MVP 3): Spec 018 (HR onboarding & R 19.6 LStR jubilee portal,
     │     Q4 cutoff circuit breakers, Slack HITL INV-HITL-03, Pipeline B campaigns)
     └── Assumption Test: >=10 retained accounts requesting scheduled employee dispatches
```

---

## 6. Metrics Architecture, Guardrails & Kill Criteria

### North Star & Balanced Guardrails

| Metric Layer | Primary Metric | Mandatory Anti-Gaming Guardrail |
| :--- | :--- | :--- |
| **North Star** | **Recurring B2B Gift Boxes / Month** (target `36–72/mo` by M6 via `9 accounts/mo` ramp) | **0** statutory tax-cap breaches (`> €50.00 net` / `> €60.00 gross`); **0** missing GPSR/VerpackG listings |
| **Sample Funnel (HEART)** | `< 5 min` operator time per client-logo sample kit; `>= 25%` sample-to-account close | **HITL Rubber-Stamp Alert:** `approvalRate > 98%` or `medianDwellMs < 5000` (`n >= 10`) |
| **Unit Economics (AARRR)** | True net margin `>= 38%` post-15% designer share & return reserve (Premium >= `35%`) | Alert on any tier `< 35%` (`3500` bps) or `< €15` absolute contribution |
| **B2C Paid & QR Crossover** | Blended ROAS `>= 2.2x` **or** `>= 5%` B2C unboxing QR → B2B sample request | Pause Entry Tier (`€35`) paid ads if CPA `> €18` without verified B2B QR lift |
| **AI & Print Quality** | First-pass eval pass rate `>= 85%`; AI cost `< €0.70` / published SKU; misprint rate `< 2%` | Max `2` AI retries before `STUDIO_2D` fallback; late delivery `< 1%` vs. promised cutoff |

### Explicit Non-Goals (Next 2 Quarters)
- **No custom CRM, ERP, or helpdesk:** Integrate `Pipedrive`, `Billbee`, and `Zendesk` behind thin ACLs.
- **No AI text-to-image raw print artwork generator:** Operators curate/upload print-ready art; AI focuses on mockups, QC, copy, and SEO/GEO.
- **No 3D/Blender garment mesh engine or scraping of supplier web UIs** (`ADR 0006` / `ADR 0013`).
- **No multi-tenant external SaaS self-signup** (`ALLOW_PUBLIC_SIGNUP=false`).
- **No autonomous L3 unreviewed customer publishing** (`INV-HITL-01` remains non-negotiable).

### Kill / Rollback Criteria
- **B2B Direct Mail:** If sample-to-account close rate is `< 10%` after 30 dispatched kits, pause postal spend and interview HR prospects on box BOM, positioning, and pricing.
- **AI Lifestyle Mockups:** If HITL rejection for `COLOR_OR_MOCKUP_DEFECT` exceeds `25%` over 50 reviewed drafts (or cost exceeds `€1.40`/published SKU), pause auto-generation and revert to `STUDIO_2D` primary.
- **Live Fulfillment Auto-Submit:** If Gelato order-submission error rate exceeds `3%` or any duplicate order occurs, flip `DRY_RUN_PUBLISH=true` (`draft` orders) immediately.
- **Automated AI Copy:** If human edit distance exceeds `50%` across 30 drafts, keep copy manual until [brand-playbook.md](../domain/brand-playbook.md) few-shot examples are tuned.
