# `commerce` Service Rules

Bounded context for storefront publishing (`PublishJob`, immutable `PublishReceipt`, deterministic `ShopifyVariantBinding`, and ACL-isolated Shopify Admin GraphQL publishing).

## Domain Invariants
- **HITL Publish Gate (`INV-HITL-01`):** No `ProductDraft` may publish without an `APPROVED` `ReviewDecision` matching the exact `(reviewId, version, contentHash)`.
- **Print & Margin Gates (`INV-PRINT-03`, `INV-MERCH-02`):** Reject `publishingEligibility === 'BLOCKED'` (`422 UNVERIFIED_STRUCTURAL_PRINT_SPEC`) and `marginSummary.allVariantsMeetFloor === false` (`422 MARGIN_BELOW_FLOOR`). Cap `SAMPLE_ONLY` items at Shopify `DRAFT`.
- **Provider Safety (`INV-SAFE-01`, `INV-SAFE-02`):** Default `COMMERCE_PROVIDER_MODE` (`PROVIDER_MODE` fallback) to `mock` and `DRY_RUN_PUBLISH` to `true`. Enforce provider-namespaced idempotency keys (`cilqe:shopify:publish-offer:{offerId}:v{reviewVersion}`).

## Clean Architecture & DDD Boundaries
- `src/domain/` is pure TypeScript — zero imports from `node:*`, Fastify, Drizzle, `pg`, or external provider SDKs.
- All Shopify GraphQL requests and DTOs live strictly inside `src/infrastructure/adapters/shopify/`.
- Persistence owns PostgreSQL schema `commerce` exclusively (`pgSchema('commerce')`).
- HTTP endpoints enforce `@cilqe/auth` JWT verification & RBAC (`viewer`+ read, `operator`+ DRAFT/mock/sandbox publish, `admin` required for live `ACTIVE`).

## Verification
- Unit & HTTP tests: `pnpm --filter @cilqe/commerce test`
- Architecture check: `pnpm arch:check`
