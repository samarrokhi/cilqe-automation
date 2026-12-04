# ADR 0003: Self-Hosted Dashboard Authentication & Short-Lived Internal JWT Propagation

- **Status:** Accepted
- **Date:** 2026-12-01
- **Related Spec:** [002-dashboard-auth](../features/002-dashboard-auth/spec.md)

## Context

`apps/dashboard` needs operator authentication, role-based access control (RBAC), and optional OAuth without breaking two foundational monorepo laws ([ADR 0001](./0001-monorepo-clean-arch-ddd.md)):
1. `apps/dashboard` MUST NOT connect directly to PostgreSQL or import backend services (`dashboard-no-service-imports`).
2. Downstream Fastify services (`catalog-templates`, `staging-hitl`, etc.) require verifiable operator identity and roles for audit trails and HITL approvals (both from Dashboard and Slack).

## Decision

1. **Dedicated `services/identity` Bounded Context + Better Auth:**
   - Run self-hosted **Better Auth** inside a 4-layer Clean Architecture service (`services/identity`) owning the isolated PostgreSQL `auth` schema, keeping `apps/dashboard` completely DB-free.
   - Support Email/Password (with closed public self-signup) and optional Google/Slack OAuth, plus `slackUserId` linking to unify Dashboard and Slack HITL RBAC.
2. **Next.js BFF Session Cookie -> Short-Lived `EdDSA` Internal JWT:**
   - Browser sessions use `HttpOnly`, `SameSite=Lax` cookies proxied through Next.js BFF Route Handlers (`/api/auth/*`).
   - For microservice API calls, the BFF exchanges the verified session cookie at `services/identity` (`POST /v1/tokens/internal`) for a short-lived (`<= 300s`) **Ed25519 (`EdDSA`)** signed JWT (`OperatorClaims`) and passes `Authorization: Bearer <jwt>`.
3. **Zero-Trust Verification via `@cilqe/auth` (`packages/auth`):**
   - Only `services/identity` holds `INTERNAL_JWT_PRIVATE_KEY`; all other services hold only the public key / JWKS and verify requests using `createFastifyAuthGuard`. Raw client identity headers (`X-Actor-Id`) are never trusted.
4. **3-Role RBAC (`admin`, `operator`, `viewer`):**
   - Clear separation between read-only visibility (`viewer`), daily POD operations & HITL sign-off (`operator`), and user/override administration (`admin`).

## Alternatives Considered

- **Running Better Auth directly inside `apps/dashboard`:** Couples the Next.js frontend directly to PostgreSQL and breaks bounded-context isolation for Slack user lookup in `staging-hitl`; rejected.
- **External SaaS IdP (Auth0 / Clerk):** Adds external vendor lock-in, recurring cost, and network dependencies for local/offline CI testing; rejected.
- **Forwarding unsigned `X-Actor-Id` + shared static secret:** Weakens blast-radius isolation compared to asymmetric `Ed25519` short-lived JWTs; rejected.

## Consequences & Guardrails

- `.dependency-cruiser.cjs` keeps Drizzle/Postgres and Better Auth confined to `services/identity/src/infrastructure/`, preserving `apps/dashboard` isolation.
- `apps/dashboard/src/middleware.ts` excludes `/api/*` from `config.matcher` (`'/((?!api/|_next/static|_next/image|favicon.ico).*)'`) because Next.js BFF Route Handlers enforce session cookie -> EdDSA JWT exchange and CSRF `Origin` parity directly (`proxyAuthenticatedUpstream`); combined with `experimental.proxyClientMaxBodySize: '30mb'` in `apps/dashboard/next.config.ts`, this prevents Next.js middleware body cloning from truncating multipart artwork uploads `>10 MB`.
- `PROVIDER_MODE=mock` seeds deterministic local `admin`/`operator`/`viewer` test accounts and fixture Ed25519 keys so `pnpm verify` and Playwright E2E run 100% offline.
