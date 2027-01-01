# Cilqe Trigger-Driven MVP Product Roadmap

- **Status:** Active Roadmap
- **As Of:** January 2027 (Synced to M1 Feb 2027 – M12 Jan 2028)
- **Beads Epics:** `cilqe-bj2` (MVP 0, active: `cilqe-bj2.1`..`cilqe-bj2.4`) · Deferred trigger-gated: `cilqe-giu` (Spec 014), `cilqe-bsr` (Spec 015), `cilqe-li5` (Spec 016), `cilqe-p9k` (Spec 017), `cilqe-7qb` (Spec 018)
- **Guiding Principle:** *Do things that don't scale first → automate **only** when a measurable order volume or operational pain trigger hurts.*
- **Related Docs:** [business-plan-reference.md](./business-plan-reference.md), [vision-and-strategy.md](./vision-and-strategy.md), [brand-playbook.md](../domain/brand-playbook.md)

---

## 1. Why Trigger-Driven MVP (Avoiding Premature Scaling)

Based on the [business plan revenue ramp](./business-plan-reference.md#6-financial-ramp--ibb-grant-summary):
- **M1 (Feb 2027):** `€0` revenue (**0 orders**)
- **M2 (Mar 2027):** `€500` revenue (**~10 boxes total** — ~1 order every 3 days)
- **M3 (Apr 2027):** `€1,500` revenue (**~30 boxes total** — ~1 order/day)
- **M4–M5 (May–Jun 2027):** `€2,200–€3,100` revenue (**~44–62 boxes/mo**)

At **10–30 boxes/month**, engineering throughput is *not* the bottleneck — **demand validation and physical sample quality are**. Building full fulfillment, ERP, Printify failover, and pSEO automation upfront would waste solo-founder runway before proving HR buyers convert on the **€50 Core Gift Box**.

```text
JAN 2027          FEB–MAR (M1–M2)      APR–JUN (M3–M5)       JUL–OCT (M6–M9)        NOV 2027–JAN 2028 (M10–M12)
€0/mo             €0 -> €500/mo        €1.5k -> €3.1k/mo     €4.2k -> €6.5k/mo      €7.2k -> €8.0k/mo (Y2: €145k)
0 orders          ~10 boxes/mo         ~30–62 boxes/mo       ~85–130 boxes/mo       ~145–160+ boxes/mo
  │                    │                     │                      │                       │
  ▼                    ▼                     ▼                      ▼                       ▼
[MVP 0: LAUNCH]   [HOLD & VALIDATE]    [MVP 1: UNBLOCK OPS]   [MVP 2: SCALE ENGINE]  [MVP 3: PLATFORM & Q4]
• Spec 013 BFF    • 4–8 wk feature     • Spec 014: Slim       • Spec 016: Shopify    • Spec 018: HR Jubilee /
  media fix         freeze               Gelato v4 + Billbee    Bundles + DE/EN AI     Onboarding Auto-Dispatch
• DE/EN Brand     • Ship 1st samples   • Spec 015: Express      Copy & pSEO/GEO      • Slack HITL (team > 1)
  Playbook        • Send 150 letters     Client-Logo Sample   • Spec 017: Printify   • Q4 Cutoff Breakers +
• Shopify DE/EUR  • Validate BOM, CPA    Flow + DACH Tax/       Failover + AI Eval     Pipeline B Campaigns +
  smoke test        & HR close rates     GPSR Guardrails        & Royalty Ledger       Cohort LTV Analytics
```

---

## 2. Stage-by-Stage MVP Ladder

### MVP 0 — First Revenue & Demand Proof *(Jan–Mar 2027 · 0–30 boxes/mo)*
**Goal:** Launch the legal German storefront, inspect first physical samples, send the first 150 direct-mail letters, and ship the first 10–30 real boxes with **~3–5 days total engineering**.

- **One Minimal Code Fix:** Hydrate `mockupDataUrls` server-side in the Next.js BFF when `/reviews` calls `/api/commerce/shopify/publish` so color-matched mockups actually upload to Shopify `DRAFT`. *(Defer wiring the Temporal `COMMERCE_PUBLISH` worker until MVP 1.)*
- **Live Storefront Smoke Test:** Verify 3 flagship SKUs in a live Shopify **DE/EUR** dev store (variant-color `mediaId` carry-through PDP → Cart → Checkout, metafields, `ShopifyVariantBinding` rows).
- **Concierge / Off-the-Shelf Ops (Zero New Backend Code):**
  - **Gift Boxes:** Assemble Entry/Core/Premium boxes directly in Shopify Admin using Shopify's free native **Shopify Bundles** app.
  - **Tax & Compliance:** Set exact net prices (`€35.00`, `€50.00`, `€75.00/€79.00`) manually in Shopify; include EU GPSR block from [brand-playbook.md](../domain/brand-playbook.md) on PDPs/footer; log packaging weights in Billbee / spreadsheet for LUCID.
  - **Fulfillment (~15 min/day):** Shopify → **Billbee ERP** (German invoices + DHL Business labels); submit 10–30 blank orders to Gelato manually and kit gift boxes at the Berlin desk (`HYBRID_KITTING`).
  - **B2B Sample Kits & QR Tracking:** Use existing `/studio` to render client logos (~3–5 min/kit); print static UTM QR codes (`?src=mail-01` vs. `?src=box-qr`) → simple Shopify form → **Pipedrive CRM**.
  - **SEO / GEO Validation:** Publish 5–8 manual German B2B landing pages in Shopify Pages (+ Schema.org FAQ snippet) to discover which keywords actually drive sample requests.
- **Deliberate Engineering Freeze:** Pause new backend feature work during **Feb–Mar 2027** (4–8 weeks) to focus founder energy on samples, direct mail, and closing the first 3–9 corporate accounts.
- **MVP 0 Validation Gate (required before starting MVP 1):**
  - [ ] First 3 physical Gelato blank samples inspected & logged (non-electronic M1–M3 BOM verified).
  - [ ] `>= 15` inbound B2B sample requests from direct mail / QR cards.
  - [ ] `>= 3` paying corporate accounts **or** `>= 30` total boxes/month proving product-market fit.

---

### MVP 1 — Unblock Daily Operations *(Trigger: `>= 30–50 boxes/mo` OR `>= 10 custom sample kits/mo` OR `> 45 min/day` manual ops)*
**Goal:** Automate only the 2–3 workflows proven to steal founder hours at 1–2+ orders/day.

- **Spec 014 (Slim Fulfillment Loop):**
  - Short-lived signed public print-file URLs from MinIO/R2 (required by Gelato Orders API v4).
  - Shopify `orders/paid` webhook (`X-Shopify-Hmac-Sha256` verified, deduplicated) → Temporal `orderFulfillmentWorkflow` routing `DIRECT_POD` (Gelato Orders v4, `orderType: "draft"` in sandbox) or `HYBRID_KITTING` (Billbee ERP packing/DHL webhook) → Shopify `fulfillmentCreate` tracking sync.
  - Admin-gated `ACTIVE` storefront publishing + 1-click Calibration Sample ordering.
- **Spec 015 (Express B2B Sample Flow + DACH Tax/GPSR Guardrails):**
  - 1-screen **"Client Logo Drop-In"** shortcut reusing `creative-studio`: upload prospect logo → instant Core `€50` Box photoreal mockup → 1-click sample dispatch + Pipedrive webhook + dynamic QR attribution.
  - Upgrade `services/merchandising` pricing engine: Packaging/Collateral BOM, `€5.90` pass-through shipping mode, **15% Designer Share**, hard **`INV-TAX-01` statutory tax ceilings** (`€50.00 net` §4/§8 EStG, `€50.42 net / €60.00 gross` R 19.6 LStR), and structured EU GPSR / VerpackG LUCID metafields.
  - Targeted modularization of `OfferDetailClient.tsx` / `BundleDetailClient.tsx` *only* for panels touched by DACH BOM/Tax changes.

---

### MVP 2 — Scale Engine & Supply Resilience *(Trigger: `>= 80–100 boxes/mo` OR `>= 10 B2B accounts` OR manual pSEO pages drive `>= 5` leads/mo)*
**Goal:** Scale catalog velocity, organic DACH acquisition, and supplier failover ahead of Q4 peak.

- **Spec 016 (Automated Shopify Bundles + DE/EN AI Copy & pSEO/GEO):**
  - Publish `ProductBundle` via Shopify GraphQL `productBundleCreate` with automatic bundle-to-child-SKU expansion on `orders/paid`.
  - L1 HITL DE/EN AI Copy Assistant grounded in [brand-playbook.md](../domain/brand-playbook.md) + Schema.org JSON-LD (`Product`, `Offer`, `FAQPage`) + pSEO landing page templates (`Industry × Occasion × €50 Tax Tier`) built from MVP 0's winning keywords.
- **Spec 017 (Printify Failover + AI Eval/Cost Ledger + Royalty Report):**
  - `PrintifyCatalogAdapter` + `PrintifyOrdersAdapter` behind existing domain ports for Q4 failover and margin arbitration.
  - Persist AI `(modelId, promptVersion, latencyMs, retryCount, estimatedCostCents)` + Golden VLM visual eval gate before HITL (logo/text fidelity, contrast, IP risk) + automated monthly **15% Designer Royalty** payout report.

---

### MVP 3 — Recurring Corporate Platform & Q4 Peak *(Trigger: `>= €6.5k–€8k/mo` OR `>= 10 retained accounts` OR hiring 2nd operator)*
**Goal:** Turn Cilqe into an automated corporate retention platform capable of Q4 volume and multi-operator collaboration.

- **Spec 018 (HR Jubilee Portal, Q4 Cutoffs, Slack HITL & Pipeline B):**
  - Self-serve B2B HR portal: upload new-hire *Probezeit* dates and employee birthdays/jubilees (`R 19.6 LStR` €60 gross limit) → Temporal lead-time-buffered auto-dispatch (`INV-MERCH-01`).
  - Q4 DHL & Gelato/Printify cutoff circuit breakers (auto-subtract 2–3 day safety buffer).
  - **Slack Interactive HITL (`INV-HITL-03`)** when designers or ops staff join.
  - **Pipeline B Omnichannel `CampaignPackage`** (LinkedIn/Xing/Instagram assets + short-form video hooks) & closed-loop cohort LTV analytics (B2C CPA vs. QR → B2B LTV, CVR by mockup tier, return root causes).

---

## 3. Pillar-by-Pillar Capability Evolution

| Product Pillar | **MVP 0 · Concierge**<br>*(0–30 boxes/mo)* | **MVP 1 · Assisted Ops**<br>*(30–70 boxes/mo)* | **MVP 2 · Automated Scale**<br>*(70–130 boxes/mo)* | **MVP 3 · Platform**<br>*(130+ boxes/mo · Team > 1)* |
| :--- | :--- | :--- | :--- | :--- |
| **Storefront & Gift Boxes** | Single base items from Cilqe → Shopify `DRAFT`; free **Shopify Bundles** app for 3 tiers | Standardize 3–5 winning gift-box templates in Cilqe | Automated `productBundleCreate` + child-SKU expansion | Dynamic B2B/B2C tiers, seasonal drops & collections |
| **Pricing, Tax & Compliance** | Manual exact net prices; GPSR text in PDP/footer; LUCID weights in sheet/Billbee | `INV-TAX-01` (`€50`/`€60` caps), Packaging BOM, 15% Royalty, pass-through shipping, GPSR/LUCID metafields | Live Gelato shipping estimates, return reserve, Break-Even CAC, Royalty payout report | Realized net-margin analytics per SKU (actual refunds & CPA) |
| **Fulfillment & Suppliers** | Billbee ERP + DHL Business; manual Gelato orders + Berlin studio kitting (~15 min/day) | Signed print URLs; `orders/paid` → Gelato v4 (`DIRECT_POD`) / Billbee (`HYBRID_KITTING`) + tracking sync | `Printify` failover adapter + 1-click Calibration Sample ordering | Smart cost/SLA supplier routing + Q4 cutoff breakers (`INV-MERCH-01`) |
| **B2B Sales & Sample Engine** | Existing `/studio` for client logos; static UTM/QR → Shopify form → Pipedrive | 1-screen Client-Logo Drop-In → Core €50 mockup → 1-click sample + Pipedrive webhook | Self-serve quote/sample links in Pipedrive + tracked B2C-QR → B2B rate | HR pre-boarding (*Probezeit*) & `R 19.6 LStR` jubilee auto-dispatch |
| **AI Creative, SEO & GEO** | Existing Specs 006–012 mockups; 5–8 manual German B2B landing pages | Creative frozen; identify winning manual keywords & objections | DE/EN L1 HITL AI copy + Schema.org GEO + pSEO templates + VLM evals & AI cost ledger | Pipeline B `CampaignPackage` + short-form video + edit-to-eval flywheel |
| **HITL & Governance** | Solo founder in existing `/reviews` workbench | Same `/reviews` workbench; minimal targeted UI updates | Exception-first triage across drafts + pSEO/copy; rubber-stamp telemetry | Slack Interactive HITL (`INV-HITL-03`) for multi-operator team |

---

## 4. Slimmed Spec Sequence & Exact Unlock Gates

| Spec / Slice | Beads ID | Scope | Trigger to Start *(Do NOT start earlier)* | Kill / Pause Condition |
| :--- | :--- | :--- | :--- | :--- |
| **MVP 0 Patch** *(Spec 013 completion)* | `cilqe-bj2` (`cilqe-bj2.1`..`4`) | BFF `mockupDataUrls` upload bridge + DE/EUR Shopify dev-store smoke test + DE/EN `brand-playbook.md` | **Now (Jan 2027)** — required for M1 launch | — |
| **Spec 014** *(Slim Fulfillment)* | `cilqe-giu` *(deferred)* | Signed print URLs + `orders/paid` → Gelato v4 / Billbee webhook + tracking sync | `>= 30 boxes/mo` **OR** manual ops `> 45 min/day` for 2 weeks | Flip `DRY_RUN_PUBLISH=true` if submission error rate `> 3%` |
| **Spec 015** *(B2B Sample Express + DACH Tax/GPSR)* | `cilqe-bsr` *(deferred)* | Client-Logo Drop-In + QR/Pipedrive + BOM/15% Royalty/`INV-TAX-01`/GPSR/LUCID | `>= 10 custom sample kits/mo` **OR** `>= 10 active SKUs/boxes` | Pause direct-mail automation if sample close `< 10%` after 30 kits |
| **Spec 016** *(Bundles + DE/EN GEO/pSEO)* | `cilqe-li5` *(deferred)* | Shopify `productBundleCreate` + L1 HITL DE/EN copy & Schema.org GEO + pSEO | Manual landing pages drive `>= 5` organic leads/mo **AND** `>= 60 boxes/mo` | Pause AI copy drafts if human edit distance `> 50%` across 30 drafts |
| **Spec 017** *(Printify Failover + AI Evals)* | `cilqe-p9k` *(deferred)* | Printify ACL adapter + AI cost/model ledger + Golden VLM eval + Royalty report | Pre-Q4 (`Jul–Sep 2027`) **OR** first Gelato stockout / SLA `> 72h` | Keep Gelato primary if Printify defect rate `> 2%` on sample audit |
| **Spec 018** *(HR Jubilee Portal + Pipeline B)* | `cilqe-7qb` *(deferred)* | Recurring HR/jubilee auto-dispatch, Q4 cutoff breakers, Slack HITL, campaigns | `>= 10 retained B2B accounts` **OR** `>= €6.5k/mo` / 2nd operator | Defer Slack/social if solo founder remains efficient in `/reviews` |

---

## 5. Open Founder Decisions (Before M1 Launch)

- [ ] **Decision A — Fulfillment & Electronics BOM:** Confirm `HYBRID_KITTING` (Gelato blanks + Berlin studio/micro-3PL kitting + Billbee/DHL Business) for multi-item rigid gift boxes, and confirm deferring **Qi wireless chargers** until ElektroG (WEEE-Reg.-Nr.) / CE documentation is complete.
- [ ] **Decision B — Premium Tier Pricing:** Confirm whether **Premium Tier** moves from `€75.00 net` (`33.6%` post-royalty) to **`€79.00 net`** (~37% post-royalty) or trims COGS by `€2.50` to satisfy `INV-MERCH-02` (`>= 35%` floor).
- [ ] **Decision C — Official Legal Identifiers:** Supply official Berlin registered street address, legal/support email, and ZSVR `LUCID` registration number to complete placeholders in [brand-playbook.md](../domain/brand-playbook.md).
