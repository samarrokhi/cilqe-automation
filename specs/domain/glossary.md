# Domain Glossary (Ubiquitous Language)

All specs, contracts, database schemas, and TypeScript symbols across `cilqe-automation` MUST use these terms consistently.

## Core Supply & Creative Concepts (Pipeline A)

- **Provider ID (`ProviderId`):** Canonical identifier of an integrated POD supplier (`gelato` as the first provider), resolved behind a `ProviderCatalogAdapter` port.
- **Provider Catalog Adapter (`ProviderCatalogAdapter`):** Clean Architecture domain port for browsing external supplier catalogs, family-paginated product search (`CatalogSearchResponseDto`), cached family hydration (`HydrateCatalogFamiliesResponseDto`), live full-family variant retrieval (`CatalogFamilyVariantsResponseDto`), and chunked per-SKU base price lookups (`CatalogVariantPricesResponseDto`) without leaking vendor DTOs into `domain/`.
- **Gelato Product UID (`GelatoProductUid`):** The canonical external product identifier in Gelato's catalog API mapped via an Anti-Corruption Layer.
- **Catalog Family Detail (`CatalogFamilyDetail`):** Ephemeral, read-only supplier product line grouped deterministically by `(provider, externalFamilyKey)` with fixed `familyAttributes`, `variantAxes`, studio preview metadata, and paginated active `CatalogVariantDetail` items loaded on demand without database persistence.
- **Catalog Variant Detail (`CatalogVariantDetail`):** Ephemeral, read-only supplier SKU (`externalProductUid`) inside a `CatalogFamilyDetail`, holding variant axis options, swatch `colorHex`, physical `dimensions`, `weightGrams`, `isPrintable`/`isStockable`, and fulfillment country availability (`supportedCountries`/`notSupportedCountries`).
- **Catalog Variant Price Quote (`CatalogVariantPriceQuote`):** Ephemeral, TTL-cached base manufacturing cost quote (`externalProductUid`, `country`, `currency`, `unitCostCents`, `fetchedAt`) fetched synchronously in bounded chunks via `ProviderCatalogAdapter` (never persisted until committed into a `ProductOffer` or `ProductBundleItem`).
- **Print Placement (`PrintPlacement`):** Canonical print-area key (`default` | `back`) matching Gelato Orders API v4 `files[].type`.
- **Print Profile (`PrintProfile`):** Internal, provider-agnostic print-surface specification owned by `services/creative-studio` (keyed by `(id, category, placement)`), defining `widthInches`, `heightInches`, `minDpi` (`>= 300`), `bleedMarginPx`, `safeMarginPx`, `requireAlpha`, and `defaultFileType` without relying on Gelato Templates.
- **Print Area (`PrintArea`):** A named printable surface (`default`, `back`, `wraparound`) defined by a `PrintProfile` with physical dimensions, minimum required DPI (`>= 300`), bleed margin, and safe-zone coordinates.
- **Artwork Package (`ArtworkPackage`):** A validated, content-addressed bundle of uploaded print artwork owned by `services/creative-studio`, verified via pre-flight checks against compatible `PrintProfile`s (DPI, color space, alpha transparency, bleed/safe-zone bounds) and stored immutably in MinIO/S3 by SHA-256 `contentHash`.
- **Studio Blank Base (`StudioBlankBase`):** A curated blank studio base asset (`baseImageKey`, `tintMaskKey`, calibrated `printZone`) per `(category, view)` used by deterministic 2D mockup compositing.
- **Mockup Asset (`MockupAsset`):** A content-addressed rendered product preview (`kind`: `STUDIO_2D` | `AI_LIFESTYLE`, `scenePreset`, `colorHex`, `view`, `contentHash`, `storageKey`, `mimeType`, `widthPx`, `heightPx`) stored in MinIO/S3.
- **Mockup Render Job (`MockupRenderJob`):** A tracked Temporal-orchestrated rendering run (`PENDING` | `RUNNING` | `COMPLETED` | `PARTIAL_SUCCESS` | `FAILED`) producing deterministic `STUDIO_2D` composites and optional `AI_LIFESTYLE` scenes for a `ProductOffer` or `ProductBundleItem`.
- **Product Draft (`ProductDraft`):** A candidate product combining a `READY_FOR_REVIEW` `ProductOffer` or `ProductBundle`, validated `ArtworkPackage` placement(s), rendered `MockupAsset`s, and SEO copy, awaiting HITL approval before Shopify Admin GraphQL publish and Gelato Orders v4 fulfillment.

### Retired Legacy Supply Terms (Superseded by ADR 0006 / Spec 005)
- `BlankTemplate`, `BlankTemplateRevision`, `ProviderTemplateAdapter`, `TemplateVariant`, `MarketPrice`, `PreviewAsset`, and `IngestionRun` were retired when Gelato Ecommerce Templates ingestion was replaced by direct Product Catalog v3 sourcing (`services/catalog-templates`), `services/creative-studio`, and `services/merchandising`.

## Governance, Identity & HITL Concepts

- **Operator Identity (`OperatorIdentity`):** Authenticated internal control-plane user managed by `services/identity`, carrying canonical `userId`, `email`, `roles[]` (`Role`), optional unique `slackUserId`, and `isActive`.
- **Role (`Role`):** Authorization level (`admin` | `operator` | `viewer`) enforced across `apps/dashboard`, backend Fastify services via `@cilqe/auth`, and Slack HITL actions.
- **Internal Auth Token (`InternalAuthToken`):** Short-lived (`<= 300s`) EdDSA-signed JWT (`OperatorClaims`) minted by `services/identity` for the Next.js BFF to authenticate calls to backend microservices.
- **Review Item (`ReviewItem`):** A staged artifact (`ProductDraft` or `CampaignPackage`) queued in `staging-hitl` for human approval via `apps/dashboard` or Slack interactive messages.
- **Review Version (`ReviewVersion`):** Monotonically increasing integer version on a `ReviewItem`. Every HITL decision (`APPROVE`, `REJECT`, `REQUEST_CHANGES`) MUST bind to an exact `(reviewId, version)` to prevent stale approvals.

## Demand & Merchandising Concepts (Pipeline B)

- **Product Offer (`ProductOffer`):** A persisted merchandising snapshot owned by `services/merchandising`, capturing `title`, `provider`, `catalogUid`, `externalFamilyKey`, locked target market (`country`, `currency`), family metadata snapshot, and one or more selected `OfferVariantSnapshot` items with loaded base manufacturing costs (`unitCostCents`), awaiting Stage 2 artwork/retail-pricing enrichment.
- **Product Bundle (`ProductBundle`):** A persisted merchandising collection owned by `services/merchandising`, holding `title`, locked target market (`country`, `currency`), and an ordered list of `ProductBundleItem` entries sharing the same `(country, currency)`.
- **Product Bundle Item (`ProductBundleItem`):** A line item inside a `ProductBundle`, carrying its own `id`, optional `label` (defaulting to the family title), `quantity` (`>= 1`), product family snapshot, and one or more selected `OfferVariantSnapshot` items. The same supplier product family MAY appear multiple times in a bundle as separate items (e.g., distinct color subsets).
- **Offer Variant Snapshot (`OfferVariantSnapshot`):** A self-contained snapshot of a curated supplier SKU (`externalProductUid`, `title`, `options`, `colorHex`, `weightGrams`, `dimensions`, `supportedCountries`, `notSupportedCountries`, `unitCostCents`, `currency`, `priceFetchedAt`) stored inside a `ProductOffer` or `ProductBundleItem` without cross-service foreign keys.
- **Offer Status (`OfferStatus`):** Lifecycle state (`DRAFT` | `READY_FOR_REVIEW`) on `ProductOffer` and `ProductBundle` governing readiness for Stage 3 HITL submission.
- **Offer Pricing Config (`OfferPricingConfig`) / Bundle Pricing Config (`BundlePricingConfig`):** Commercial pricing configuration storing retail price strategy (`UNIFORM` | `PER_VARIANT` for offers; `bundleRetailPriceCents` for bundles), `estimatedShippingCents`, `channelFeeBps`, `fixedChannelFeeCents`, and `targetMinMarginBps`.
- **Margin Summary (`MarginSummary`):** Server-computed profitability report on `ProductOffer` and `ProductBundle` calculating `channelFeeCents`, `netProfitCents`, `grossMarginBps`, and `allVariantsMeetFloor` against `INV-MERCH-02`.
- **Offer Creative Binding (`OfferCreativeBinding`):** Merchandising snapshot referencing `placements[]` (`placement`, `printProfileId`, `artworkPackageId`, `artworkContentHash`, offsets/scale), `mockupAssetIds[]`, and `primaryMockupAssetId`.
- **Merchandising Event (`MerchandisingEvent`):** A calendar milestone, seasonal holiday, or corporate date evaluated alongside POD production + shipping lead times to trigger bundle planning.
- **Bundle Proposal (`BundleProposal`):** A curated grouping of approved Shopify products with target audience, pricing/margin guardrails, and campaign rationale.
- **Campaign Package (`CampaignPackage`):** A multi-channel marketing bundle (landing page payload, ad copy, video scripts, channel-sized promo images) staged for final HITL approval.
- **Publish Receipt (`PublishReceipt`):** An immutable record of an idempotent publish operation to an external channel (`website`, `linkedin`, `instagram`) or storefront (`shopify`), capturing external IDs, timestamps, and `PROVIDER_MODE`.
