# `staging-hitl` Service Rules

Bounded context for Human-in-the-Loop (HITL) review governance (`ProductDraft`, `ReviewItem`, `ReviewVersion`, immutable `ReviewDecision`, risk-first triage, and anti-rubber-stamping metrics).

## Domain Invariants
- **Version-Locked Decisions (`INV-HITL-01`, `INV-HITL-02`):** Every `ReviewDecision` MUST bind to the exact `(reviewId, version, contentHash)`. Mismatches return `409 STALE_REVIEW_VERSION`. Any edit to a `ProductDraft` increments `version`, recomputes `contentHash`, and resets `reviewStatus` to `PENDING_REVIEW`.
- **Structured Rejections:** `REJECT` and `REQUEST_CHANGES` require at least one `RejectionReasonCode` (`422 REASON_CODE_REQUIRED` otherwise).
- **Anti-Rubber-Stamping Telemetry:** `GET /v1/reviews/metrics` flags `rubberStampAlert: true` when `sampleSize >= 10` and (`approvalRate > 0.98` or `medianDwellMs < 5000`).

## Clean Architecture & DDD Boundaries
- `src/domain/` is pure TypeScript — zero imports from `node:*`, Fastify, Drizzle, `pg`, or external provider SDKs. Hashing is injected via `HasherPort`.
- Zero cross-service imports (`services/merchandising`, `services/commerce`, `services/creative-studio`).
- Persistence owns PostgreSQL schema `hitl` exclusively (`pgSchema('hitl')`).
- HTTP endpoints enforce `@cilqe/auth` JWT verification & RBAC (`viewer`+ read, `operator`+ mutate) and validate payloads via `@cilqe/generated-types`.

## Verification
- Unit & HTTP tests: `pnpm --filter @cilqe/staging-hitl test`
- Architecture check: `pnpm arch:check`
