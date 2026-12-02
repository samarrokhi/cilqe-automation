# Domain Glossary (Ubiquitous Language)

All specs, contracts, database schemas, and TypeScript symbols across `cilqe-automation` MUST use these terms consistently.

## Core Supply Concepts (Pipeline A)

- **Blank Template (`BlankTemplate`):** A provider-agnostic physical POD product definition (e.g., 11oz ceramic mug, unisex t-shirt) identified by `(provider, externalTemplateId)`, holding `version`, canonical `contentHash`, lifecycle `status` (`DRAFT` | `ACTIVE` | `NEEDS_REVIEW` | `ARCHIVED`), mirrored `PreviewAsset` imagery, **Template Variants**, and **Print Areas**.
- **Blank Template Revision (`BlankTemplateRevision`):** An immutable append-only snapshot and structured diff (`priceChanges`, `variantsAdded`/`Removed`, `printAreaChanges`, `breakingPrintChange`) recorded whenever a `BlankTemplate`'s `contentHash` changes.
- **Provider ID (`ProviderId`):** Canonical identifier of an integrated POD supplier (`gelato` as the first provider), resolved behind a `ProviderTemplateAdapter` port.
- **Provider Template Adapter (`ProviderTemplateAdapter`):** Clean Architecture domain port for fetching external blank templates and unit base costs without leaking vendor DTOs into `domain/`.
- **Provider Catalog Adapter (`ProviderCatalogAdapter`):** Clean Architecture domain port for browsing external supplier catalogs, family-paginated product search (`CatalogSearchResponseDto`), cached family hydration (`HydrateCatalogFamiliesResponseDto`), and best-effort per-SKU base costs without leaking vendor DTOs into `domain/`.
- **Template Variant (`TemplateVariant`):** A purchasable configuration (e.g., `White - M`, lifecycle `ACTIVE` | `DISCONTINUED`) belonging to a `BlankTemplate`, binding `externalVariantId`, `externalProductUid` (`GelatoProductUid` for Gelato), options, per-market **Market Prices**, and variant-specific **Print Areas**.
- **Market Price (`MarketPrice`):** A `(country, currency, unitCostCents)` cost entry attached to a `TemplateVariant`, enabling multi-region pricing without overwriting other markets.
- **Gelato Product UID (`GelatoProductUid`):** The canonical external product identifier in Gelato's catalog API mapped via an Anti-Corruption Layer.
- **Preview Asset (`PreviewAsset`):** A mirrored copy of a vendor blank preview image stored in MinIO/S3 by content hash (`storageKey`, `contentHash`, `mimeType`) so expiring vendor URLs never break Dashboard previews.
- **Ingestion Run (`IngestionRun`):** A tracked batch execution (`TemplateIngestionWorkflow`) importing one or more external templates, reporting `RUNNING`, `COMPLETED`, `PARTIAL_SUCCESS`, or `FAILED` with per-template results.
- **Raw Product Family (`RawProductFamily`):** A provider-agnostic logical product line keyed by `(provider, externalFamilyKey)` grouping raw catalog SKUs (`RawProductVariant`s) that share fixed attributes (brand, style, cut, fabric, print placement, or `MugMaterial`) while varying across axes such as color, garment/mug size, or paper format.
- **Raw Product Variant (`RawProductVariant`):** An individual raw provider SKU (`externalProductUid`) inside a `RawProductFamily`, holding variant axis options, swatch `colorHex`, physical `dimensions`, `weightGrams`, country availability (`supportedCountries`/`notSupportedCountries`), `isSelectedForOffers` offer-eligibility toggle, and per-market `MarketPrice` entries.
- **Raw Product Ingestion Run (`RawProductIngestionRun`):** A tracked batch execution (`rawProductIngestionWorkflow` or `rawProductPriceEnrichmentWorkflow`) importing raw catalog products or enriching variant prices on demand.
- **Price Enrichment Run (`PriceEnrichmentRun`):** An on-demand `RawProductIngestionRun` (`mode: 'enrich_prices'`) fetching per-variant manufacturing base costs for a target `(country, currency)` across a `RawProductFamily`.
- **House Blank (`HouseBlank`):** A curated `SHORTLISTED` `RawProductFamily` whose enabled variants (`isSelectedForOffers: true`), target-market availability, and enriched base costs have been vetted for Stage 2 artwork enrichment and Shopify offers.
- **Print Area (`PrintArea`):** A named printable surface (`front`, `back`, `wraparound`) with `placeholderName` (e.g., `ImageFront`), physical dimensions, minimum required DPI (`>= 300`), bleed margin, and safe-zone coordinates.
- **Artwork Package (`ArtworkPackage`):** A versioned bundle of generated or batch-processed print files validated against a target `PrintArea` (DPI, color profile, aspect ratio, transparency/bleed).
- **Product Draft (`ProductDraft`):** A candidate product combining a `BlankTemplate`, an `ArtworkPackage`, rendered multi-angle mockups, and SEO copy, awaiting HITL approval before Shopify sync.

## Governance, Identity & HITL Concepts

- **Operator Identity (`OperatorIdentity`):** Authenticated internal control-plane user managed by `services/identity`, carrying canonical `userId`, `email`, `roles[]` (`Role`), optional unique `slackUserId`, and `isActive`.
- **Role (`Role`):** Authorization level (`admin` | `operator` | `viewer`) enforced across `apps/dashboard`, backend Fastify services via `@cilqe/auth`, and Slack HITL actions.
- **Internal Auth Token (`InternalAuthToken`):** Short-lived (`<= 300s`) EdDSA-signed JWT (`OperatorClaims`) minted by `services/identity` for the Next.js BFF to authenticate calls to backend microservices.
- **Review Item (`ReviewItem`):** A staged artifact (`ProductDraft` or `CampaignPackage`) queued in `staging-hitl` for human approval via `apps/dashboard` or Slack interactive messages.
- **Review Version (`ReviewVersion`):** Monotonically increasing integer version on a `ReviewItem`. Every HITL decision (`APPROVE`, `REJECT`, `REQUEST_CHANGES`) MUST bind to an exact `(reviewId, version)` to prevent stale approvals.

## Demand & Merchandising Concepts (Pipeline B)

- **Merchandising Event (`MerchandisingEvent`):** A calendar milestone, seasonal holiday, or corporate date evaluated alongside POD production + shipping lead times to trigger bundle planning.
- **Bundle Proposal (`BundleProposal`):** A curated grouping of approved Shopify products with target audience, pricing/margin guardrails, and campaign rationale.
- **Campaign Package (`CampaignPackage`):** A multi-channel marketing bundle (landing page payload, ad copy, video scripts, channel-sized promo images) staged for final HITL approval.
- **Publish Receipt (`PublishReceipt`):** An immutable record of an idempotent publish operation to an external channel (`website`, `linkedin`, `instagram`) or storefront (`shopify`), capturing external IDs, timestamps, and `PROVIDER_MODE`.
