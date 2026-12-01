# Domain Glossary (Ubiquitous Language)

All specs, contracts, database schemas, and TypeScript symbols across `cilqe-automation` MUST use these terms consistently.

## Core Supply Concepts (Pipeline A)

- **Blank Template (`BlankTemplate`):** A print-ready physical POD product definition (e.g., 11oz ceramic mug, unisex t-shirt) linking a vendor catalog item (`GelatoProductUid`), blank mockup imagery, supported variants, and exact **Print Areas**.
- **Gelato Product UID (`GelatoProductUid`):** The canonical external product identifier in Gelato's catalog API mapped via an Anti-Corruption Layer.
- **Print Area (`PrintArea`):** A named printable surface (`front`, `back`, `wraparound`) with physical dimensions, minimum required DPI (`>= 300`), bleed margin, and safe-zone coordinates.
- **Artwork Package (`ArtworkPackage`):** A versioned bundle of generated or batch-processed print files validated against a target `PrintArea` (DPI, color profile, aspect ratio, transparency/bleed).
- **Product Draft (`ProductDraft`):** A candidate product combining a `BlankTemplate`, an `ArtworkPackage`, rendered multi-angle mockups, and SEO copy, awaiting HITL approval before Shopify sync.

## Governance & HITL Concepts

- **Review Item (`ReviewItem`):** A staged artifact (`ProductDraft` or `CampaignPackage`) queued in `staging-hitl` for human approval via `apps/dashboard` or Slack interactive messages.
- **Review Version (`ReviewVersion`):** Monotonically increasing integer version on a `ReviewItem`. Every HITL decision (`APPROVE`, `REJECT`, `REQUEST_CHANGES`) MUST bind to an exact `(reviewId, version)` to prevent stale approvals.

## Demand & Merchandising Concepts (Pipeline B)

- **Merchandising Event (`MerchandisingEvent`):** A calendar milestone, seasonal holiday, or corporate date evaluated alongside POD production + shipping lead times to trigger bundle planning.
- **Bundle Proposal (`BundleProposal`):** A curated grouping of approved Shopify products with target audience, pricing/margin guardrails, and campaign rationale.
- **Campaign Package (`CampaignPackage`):** A multi-channel marketing bundle (landing page payload, ad copy, video scripts, channel-sized promo images) staged for final HITL approval.
- **Publish Receipt (`PublishReceipt`):** An immutable record of an idempotent publish operation to an external channel (`website`, `linkedin`, `instagram`) or storefront (`shopify`), capturing external IDs, timestamps, and `PROVIDER_MODE`.
