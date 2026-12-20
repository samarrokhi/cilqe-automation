# Print-on-Demand (POD) Industry Economics & Merchandising Manual

Reference guide for commercial decision-making, supplier selection, pricing/margin modeling, return-risk control, and seasonal merchandising across `cilqe-automation`.

---

## 1. Market Reality & Unit Economics Waterfall

Modern Print-on-Demand has matured past casual single-tee hobby stores into a high-logistics, brand-led e-commerce sector ($13B–$15B+ globally). Because every unit is produced on demand without bulk-inventory discounts, base COGS are structurally high—making **unit contribution margin**, not gross revenue, the primary survival metric.

### Target Margin Band
- **Healthy Gross Margin:** **30%–50%** across POD catalogs; below 30% leaves insufficient buffer for paid acquisition, returns, and peak surcharges.
- **`cilqe-automation` Floor (`INV-MERCH-02`):** Default minimum gross margin floor is **`3500` bps (`35%`)**, enforced across `ProductOffer`, `ProductBundle` (worst-case variant cost), and `BundleProposal`, with default channel fee estimates of **`290` bps + `30` cents (`2.9% + $0.30`)** per [brand-playbook.md](../../../../specs/domain/brand-playbook.md).

### Full Contribution Margin Equation
```text
Net Contribution =
    Retail Price
  - Base Manufacturing Cost (blank + print method + placement surcharges)
  - Estimated Shipping Cost (domestic vs. cross-border + peak surcharges)
  - Payment / Channel Fees (e.g., Shopify Payments ~2.9% + $0.30)
  - Non-Restockable Return & Defect Reserve (typically 5–10% of revenue on apparel)
  - Customer Acquisition Cost (CAC)
```

### Worked Example — Standard Unisex Tee
| Line Item | Typical Amount (USD) | Notes |
| :--- | :---: | :--- |
| Retail Price | `$26.99` | Mid-market Shopify graphic tee |
| Base Blank + Front DTG Print | `-$10.50` | Range `~$9.00–$12.00` (Gildan vs. Bella+Canvas / heavier cotton) |
| Domestic US Shipping | `-$5.00` | Range `~$4.50–$6.00` (higher if cross-border) |
| Payment Processing (`2.9% + $0.30`) | `-$1.08` | Scales with total captured order value |
| **Pre-Return / Pre-CAC Contribution** | **`$10.41` (38.6%)** | Drops to **`$6.00–$9.00`** on higher-cost blanks or added back print |
| Return/Defect Reserve (~7% sizing/damage) | `-$1.89` | Custom prints cannot be restocked |
| **Available CAC Budget (Breakeven)** | **`~$8.52`** | Single-tee paid ads easily erase profit unless AOV rises via bundles |

**Strategic Takeaway:** Paid acquisition rarely works profitably on single low-AOV tees. Either push perceived value higher (heavyweight blanks, photoreal lifestyle brand equity) or expand **AOV** through cross-category bundles and spend thresholds.

---

## 2. Supplier Ecosystem & Trade-Off Matrix

Choose suppliers intentionally by fulfillment geography, margin target, brand presentation, and quality-control requirements—never by base price alone.

| Dimension | **Gelato** (Primary in `cilqe-automation`) | **Printful** | **Printify** |
| :--- | :--- | :--- | :--- |
| **Operating Model** | Decentralized local production network (30+ countries) | In-house / tightly controlled facilities | Aggregator marketplace of independent print providers |
| **Base Unit Cost** | Competitive; typically color-invariant, size-tiered | Higher | Lowest (especially with Premium tier) |
| **Cross-Border Economics** | Strongest for international scale; local printing reduces duties, transit time, and damage | Good in core hubs (US/EU); higher shipping outside hub regions | Varies sharply by chosen third-party print partner |
| **Brand & QC Consistency** | Strong local sustainability; verify print-guide specs carefully per SKU | Strongest consistency, white-label pack-ins & custom branding | Variable; requires sample testing and provider fallback rules |
| **Best Product Fit** | Global Shopify stores, posters/wall art, apparel at regional scale | Premium brand storefronts demanding bespoke unboxing | Margin-maximizing stores with active operator QA |

**PM Rule on `cilqe-automation` Print-Guide Provenance:** Because real supplier catalogs frequently omit complete print-area specs on certain SKUs, enforce risk-tiered gates (`INV-PRINT-03`):
- **`TIER_1_PLATEN`** (standard DTG/DTF apparel, flat posters): Allow with expanded safe margins + non-blocking provenance warning.
- **`TIER_2_GEOMETRY`** (mugs, phone cases, pillows, embroidery, uncategorized): Cap at `SAMPLE_ONLY` until `SUPPLIER_GUIDE`, `SAMPLE_VERIFIED`, `MANUFACTURER_SKU_INHERITED`, or audited `admin` override.
- **`TIER_3_STRUCTURAL`** (AOP cut-and-sew, hardcover photobooks, die-cut packaging): `BLOCKED` from `READY_FOR_REVIEW` and live publishing until backed by `SUPPLIER_GUIDE` or `SAMPLE_VERIFIED`.

---

## 3. Return Rates, Reverse Logistics & Quality Levers

- **Industry Baseline:** POD return rates average **5%–10%** (higher on apparel with poor fit guidance).
- **Non-Restockable Economics:** Unlike stocked retail, custom-printed items **cannot be resold**. Suppliers typically reimburse verified misprints or transit damage only—merchants absorb buyer's remorse and sizing errors.
- **High-Leverage Product & UX Defenses:**
  1. **Structured `ProductSizeGuide`:** Deterministic `cm` <-> `in` toggle, garment flat measurements (chest width, body length, sleeve), fit silhouette notes, and model height/size context.
  2. **Empirical Sample Verification:** Order physical calibration samples (`CalibrationGridArtwork`) for high-risk or flagship blanks and persist `SampleVerificationRecord` measurements before scaling ad spend.
  3. **Localized Fulfillment Routing:** Print closer to buyer destination (e.g., Gelato local network) to cut carrier hops and transit damage.
  4. **Care & Material Transparency:** Clear fabric GSM/composition, print feel expectations (DTG vs. DTF vs. sublimation), and washing instructions on PDPs.
  5. **Automated Defect Triage:** Route misprint claims cleanly with photo evidence and provider order IDs to minimize manual support cost.

---

## 4. Mockup Conversion Psychology & Storefront Dynamics

- **Flat PNGs (<1% CVR):** Graphics pasted rigidly onto flat cutouts trigger skepticism and look generic.
- **Photoreal & Lifestyle Mockups (1.5%–2.5%+ Apparel CVR):** Displacement-mapped studio blanks respecting fabric wrinkles, seams, heather texture, and ink opacity—paired with contextual AI lifestyle scenes and short-form video/motion previews showing drape—raise perceived value and reduce pre-purchase hesitation.
- **Shopify Independence vs. Closed Marketplaces:** Owning a Shopify storefront gives full customer data, retention channels (email/SMS), brand equity, and pricing power—at the cost of fixed overhead (subscription + app stack) and self-funded traffic acquisition (Meta/TikTok/SEO). Every catalog bet must clear both unit margin and overhead breakeven volume.

---

## 5. AOV Expansion, Bundling & Pricing Mechanics

Prefer structural basket builders over margin-eroding sitewide percentage discounts (which routinely average 25%–30% during peak periods):

1. **Thematic Cross-Category Bundles:** Pair high-intent apparel with high-margin hard goods (e.g., tee + ceramic mug + mini art print). Shared/optimized fulfillment reduces effective shipping drag per dollar of revenue.
2. **Worst-Case Variant Pricing (`INV-MERCH-02`):** Always validate `ProductOffer` and `ProductBundle` margin floors against the **highest-cost selected variant** (e.g., 2XL/3XL apparel or largest poster size) so surprise size mixes never turn orders unprofitable.
3. **Spend-Threshold Free Shipping:** Set the threshold above historical baseline AOV (e.g., `$38` baseline -> `$60` free shipping) to drive multi-item baskets.
4. **Tiered Cart Incentives:** Prefer `"Spend $50, Save $10"` over blanket `"20% Off"` to protect contribution margin on small carts.
5. **Low-COGS Gift-With-Purchase:** Use high-perceived-value, low-COGS add-ons (stickers, mini prints) to unlock threshold conversion.
6. **Peak Surcharges Baked In:** Reflect seasonal supplier/carrier handling surcharges proactively in base retail pricing before Q4 demand spikes.

---

## 6. Seasonal Merchandising & Cutoff Calendar (`INV-MERCH-01`)

POD fulfillment runs on **two sequential clocks** plus a mandatory buffer:
```text
Order Deadline = Target Event Date
               - Supplier Production Queue Time
               - Carrier Transit Time (Domestic vs. Cross-Border)
               - 2–3 Day Safety Buffer (API lag, payment holds, peak bottlenecks)
```

| Event / Season | Target Date | Merchandising Focus | Recommended Planning Lead |
| :--- | :--- | :--- | :--- |
| **Valentine's Day** | Feb 14 | Couple/heart mugs, personalized gifts | 4–6 weeks prior |
| **Mother's Day (US)** | 2nd Sunday in May | Personalized totes, pillows, photo gifts | 4–6 weeks prior |
| **Father's Day (US)** | 3rd Sunday in June | Hobby drinkware, heavyweight tees, caps | 4–6 weeks prior |
| **Halloween / Q4 Shift** | Oct 31 | Transition store banners & holiday prep | Early October |
| **Black Friday** | Late November | High-volume drops, curated bundles | 6–8 weeks prior |
| **Cyber Monday** | Monday post-BF | Extended bundle promos, digital pairings | 4–6 weeks prior |
| **Christmas / Holidays** | Dec 25 | Peak gifting: ornaments, apparel, wall art | Strict cutoffs below |

### Q4 Domestic Cutoff Guidelines (Always Verify Live Provider Dates in Late October)
- **US Domestic Standard:** Historically **Dec 9–12** depending on factory load and product category.
- **US Domestic Priority / Express:** Historically **Dec 11–17**.
- **International / Cross-Border Routing:** Often closes **prior to Black Friday** for standard shipping; proactively disable cross-border fallback routes or switch banners when cutoffs pass.
- **Safety Buffer:** Subtract **2–3 days** from official provider cutoffs for customer-facing countdowns and campaign scheduling.
