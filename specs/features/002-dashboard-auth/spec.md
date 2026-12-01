# Feature Spec 002: Dashboard Authentication, Internal JWT Propagation & RBAC

- **Status:** Draft
- **Owner:** Identity / Platform
- **Affected Bounded Contexts:** `identity`, `dashboard`, `catalog-templates` (consumer), shared `@cilqe/auth`
- **Related ADR:** [0003-dashboard-auth-and-internal-jwt](../../architecture/0003-dashboard-auth-and-internal-jwt.md)
- **Beads Epic:** TBD (create upon spec approval)

---

## 1. Problem & Goal

`apps/dashboard` is the human control plane for configuring blank POD templates, reviewing mockups, editing SEO/campaign copy, and approving HITL gates. Downstream services (`catalog-templates`, `staging-hitl`, `workflows`) also need trustworthy operator identity (`actorId`) and role authorization for audit trails (`BlankTemplateRevision.actorId`, `INV-HITL-03` reviewer RBAC) without allowing `apps/dashboard` to connect directly to PostgreSQL or share database schemas across bounded contexts.

### Goal
Establish end-to-end authentication and 3-role RBAC across the Dashboard and Fastify microservices:
1. Introduce a dedicated **`services/identity`** bounded context owning PostgreSQL schema `auth` and running self-hosted **Better Auth** (Email/Password + optional Google/Slack OAuth).
2. Protect all Dashboard routes in `apps/dashboard` via Next.js Middleware + BFF Route Handlers (`/api/auth/*`) using `HttpOnly`, `SameSite=Lax` session cookies.
3. Exchange verified session cookies at the Next.js BFF for short-lived (`<= 300s`), **EdDSA (`Ed25519`)** asymmetric signed internal JWTs (`OperatorClaims`), verified by downstream Fastify services via a shared **`packages/auth` (`@cilqe/auth`)** library.
4. Enforce **3-role RBAC** (`admin`, `operator`, `viewer`) and support optional unique **`slackUserId`** linking per user so Dashboard and Slack HITL approvals resolve to the same canonical `OperatorIdentity` and role set.

### Non-Goals
- Public self-registration (`ALLOW_PUBLIC_SIGNUP=false` by default for an internal operator control plane).
- Multi-tenant customer storefront auth (Shopify customer accounts).
- Enterprise SAML/SCIM or hardware WebAuthn MFA in v1 (extensible via Better Auth plugins later).
- Browser-to-microservice direct calls with long-lived tokens (all browser requests flow through the Next.js BFF).

---

## 2. Ubiquitous Language, Roles & RBAC Matrix

Terms follow [glossary.md](../../domain/glossary.md) and [invariants.md](../../domain/invariants.md).

### Core Domain Concepts
- **`OperatorIdentity`:** Canonical authenticated internal user (`userId`, `email`, `displayName`, `roles[]`, `slackUserId?`, `isActive`).
- **`Role`:** `'admin' | 'operator' | 'viewer'`.
- **`InternalAuthToken` (`OperatorClaims`):** Short-lived (`<= 300s`) EdDSA (`Ed25519`) JWT issued strictly by `services/identity` and verified by `@cilqe/auth`, carrying `{ sub, email, roles, slackUserId?, iss, aud, iat, exp, jti }`.

### 3-Role RBAC Matrix
| Role | Capabilities |
| :--- | :--- |
| **`viewer`** | Read-only access: view blank templates, variant pricing, revision history, ingestion run status, workflow statuses, and audit logs (`GET` routes). |
| **`operator`** | All `viewer` permissions + trigger template ingestion, edit placement/category, activate/demote templates (`DRAFT`/`NEEDS_REVIEW` <-> `ACTIVE`), launch Pipeline A/B runs, and submit HITL approvals (Dashboard & Slack). |
| **`admin`** | All `operator` permissions + create/deactivate users, assign roles, link/unlink `slackUserId`, revoke active sessions, archive templates, and pass destructive override flags (e.g., `overwritePlacementOverrides: true`). |

### Unified Slack HITL Linking (`INV-HITL-03`)
- An `admin` can bind a Slack member ID (`slackUserId`, unique when non-null) to an `OperatorIdentity`.
- Downstream `staging-hitl` resolves incoming Slack interactive button/modal `user.id` via `GET /v1/users/by-slack/{slackUserId}` and verifies the linked user is active and holds `operator` or `admin` before forwarding a Temporal HITL Signal.

---

## 3. Contract & Schema Changes

### 3.1 JSON Schema (`contracts/jsonschema/auth.json`)
- Define `Role` (`["admin", "operator", "viewer"]`), `UserProfileDto` (`id`, `email`, `displayName`, `roles`, `slackUserId`, `isActive`, `createdAt`, `updatedAt`), `CreateUserRequest`, `UpdateUserRolesRequest`, `LinkSlackUserRequest`, and `InternalTokenResponse` (`token`, `expiresAt`).

### 3.2 OpenAPI (`contracts/openapi/identity.yaml`)
- `GET /health` -> `{ status: "ok", service: "identity" }`.
- `ALL /api/auth/*` -> Better Auth handler endpoints (sign-in, sign-out, session check, optional OAuth callbacks).
- `POST /v1/tokens/internal` -> Exchanges a valid Better Auth session cookie for a short-lived EdDSA `InternalTokenResponse` (`401` if unauthenticated or inactive).
- `GET /.well-known/jwks.json` -> Exposes public `Ed25519` JWK(s) for downstream service verification.
- `GET /v1/users` (`admin`), `POST /v1/users` (`admin`), `PATCH /v1/users/{id}/roles` (`admin`), `PATCH /v1/users/{id}/slack-link` (`admin`), `POST /v1/users/{id}/revoke-sessions` (`admin`).
- `GET /v1/users/by-slack/{slackUserId}` (internal service lookup authenticated via internal service/JWT check) -> `200` `UserProfileDto` or `404`.

### 3.3 AsyncAPI (`contracts/asyncapi/events.yaml`)
- Add `OperatorUserCreated`, `OperatorRoleUpdated`, and `OperatorSessionRevoked` events under `identity.*` channels.

### 3.4 Shared Auth Package (`packages/auth`, `@cilqe/auth`)
- Pure TypeScript / `jose` verification utilities:
  - `Role`, `OperatorClaims`
  - `verifyInternalJwt(token, { publicKey | jwksUrl, issuer, audience })`
  - `requireRoles(claims, allowedRoles)`
  - `createFastifyAuthGuard({ allowedRoles, optional? })` Fastify `preHandler` hook returning `401` on missing/invalid/expired bearer JWT, `403` on missing role, and attaching verified `request.actor` (**never** reading untrusted `X-Actor-Id` / `X-Actor-Roles` headers).
  - Deterministic offline test/mock helper (`issueMockInternalJwt` / `MOCK_TEST_KEYS`) active only when `PROVIDER_MODE=mock` or in test suites.

### 3.5 Database Schema (`infra/postgres/init-schemas.sql` + `services/identity`)
- Add `CREATE SCHEMA IF NOT EXISTS auth;` to `infra/postgres/init-schemas.sql`.
- `services/identity/src/infrastructure/persistence/schema.ts` (`pgSchema('auth')`):
  - Better Auth tables (`auth.users`, `auth.sessions`, `auth.accounts`, `auth.verifications`) extended with `roles` (`jsonb` non-empty array), `slack_user_id` (`text` unique nullable), and `is_active` (`boolean` default `true`).

### 3.6 Dashboard BFF & UI (`apps/dashboard`)
- **Middleware (`src/middleware.ts`):** Protects all routes except `/login`, `/api/auth/*`, and Next.js static assets; unauthenticated requests redirect to `/login?next=<path>`.
- **Auth BFF (`/api/auth/[...all]`):** Proxies Better Auth requests/cookies between browser and `IDENTITY_SERVICE_URL` (`services/identity`), preserving `HttpOnly` cookie attributes and rejecting mismatched `Origin` headers on state-changing requests.
- **API BFF (`/api/catalog/*`, etc.):** Validates session cookie against `services/identity` (`POST /v1/tokens/internal`) and forwards `Authorization: Bearer <internalJwt>` to backend microservices.
- **Pages:**
  - `/login`: Email/password form + conditional "Continue with Google" / "Continue with Slack" buttons rendered only when configured via env (`AUTH_GOOGLE_ENABLED`, `AUTH_SLACK_ENABLED`).
  - Header bar: Authenticated user email, role badge (`admin` / `operator` / `viewer`), and Sign Out action.
  - `/admin/users`: `admin`-only UI for creating operators, updating roles, linking `slackUserId`, deactivating users, and revoking sessions (hidden/blocked with `403` for `viewer` and `operator`).

---

## 4. Security, Edge Cases & Failure Modes

1. **Zero-Trust Asymmetric Keys (`EdDSA` / `Ed25519`):** Only `services/identity` possesses `INTERNAL_JWT_PRIVATE_KEY`. Downstream services (`catalog-templates`, `staging-hitl`, etc.) hold only `INTERNAL_JWT_PUBLIC_KEY` (or JWKS URL) — a compromised downstream service cannot mint `admin` tokens.
2. **Untrusted Header Rejection (`INV-AUTH-01`):** Downstream Fastify services ignore any client-supplied `X-Actor-Id` or `X-Actor-Roles` headers; identity comes strictly from the verified `Authorization: Bearer <jwt>` signature.
3. **Closed Registration & Deterministic Bootstrap (`INV-AUTH-02`):**
   - Public `/sign-up` is disabled (`ALLOW_PUBLIC_SIGNUP=false`).
   - Startup/CLI seed reads `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD` idempotently (creates initial `admin` only if no admin exists).
4. **User Deactivation & Immediate Session Revocation:**
   - Setting `isActive: false` or calling `revoke-sessions` deletes all rows in `auth.sessions` for that user immediately and emits `OperatorSessionRevoked`. Short `<= 300s` internal JWT TTL bounds any residual cached token window.
5. **Brute-Force & Enumeration Protection:**
   - Sign-in endpoint enforces per-IP / per-email sliding-window rate limiting and returns generic `401 Invalid email or password` regardless of whether the email exists.
6. **Cookie & CSRF Defense:**
   - Session cookies are `HttpOnly`, `SameSite=Lax`, and `Secure` when `NODE_ENV=production` (over HTTPS). BFF mutations validate `Origin` / `Host` parity.
7. **Offline / Mock Mode (`PROVIDER_MODE=mock`):**
   - Seeds deterministic local test accounts (`admin@cilqe.local`, `operator@cilqe.local`, `viewer@cilqe.local`) in `InMemoryIdentityStore` with offline Ed25519 fixture keys so `pnpm verify` and Playwright auth/RBAC E2E tests execute 100% offline with zero Postgres or OAuth network calls.

---

## 5. Acceptance Criteria (Given / When / Then)

- **AC-01 (Route Protection):** Given an unauthenticated browser requesting `/` or `/admin/users`, when middleware runs, the user is redirected to `/login?next=...` and protected data is never rendered.
- **AC-02 (Email/Password Login & Session Cookie):** Given a valid operator email/password submitted on `/login`, when authentication succeeds, an `HttpOnly` session cookie is set and the user lands on their requested route showing their email and role badge.
- **AC-03 (Closed Sign-Up & Admin Provisioning):** Given `ALLOW_PUBLIC_SIGNUP=false`, unauthenticated sign-up attempts return `403`/`404`; when an `admin` submits `POST /v1/users`, a new `operator` or `viewer` account is created and can immediately sign in.
- **AC-04 (BFF -> Microservice Internal JWT Exchange):** Given an authenticated browser calling `/api/catalog/...`, the Next.js BFF obtains a short-lived (`<= 300s`) `EdDSA` internal JWT from `services/identity` and forwards `Authorization: Bearer <jwt>` to `services/catalog-templates`.
- **AC-05 (Fastify Guard & Anti-Spoofing):** Given `services/catalog-templates` (or any Fastify service using `@cilqe/auth`), requests with missing, expired, malformed, or tampered JWTs — even when accompanied by `X-Actor-Id: admin` — return `401 Unauthorized`.
- **AC-06 (3-Role RBAC Matrix):** Given `viewer`, `operator`, and `admin` tokens:
  - `viewer` can `GET` templates/revisions (`200`), and receives `403` on ingest or `PATCH` mutations.
  - `operator` can ingest (`202`) and edit/activate templates (`200`), and receives `403` on `/v1/users` or `overwritePlacementOverrides: true`.
  - `admin` succeeds on user management (`/v1/users*`) and override flags.
- **AC-07 (Slack User Linking):** Given an `admin` linking `slackUserId: "U0123ABC"` to an `operator`, `GET /v1/users/by-slack/U0123ABC` returns that operator's `id`, `roles`, and `isActive: true`; linking an already-claimed `slackUserId` to a second user returns `409 Conflict`.
- **AC-08 (Deactivation & Session Revocation):** Given an active session, when an `admin` revokes sessions or sets `isActive: false`, subsequent BFF requests and `POST /v1/tokens/internal` calls immediately reject with `401` and redirect to `/login`.
- **AC-09 (Optional OAuth Toggle):** Given Google/Slack OAuth env vars unset, `/login` renders email/password cleanly without OAuth errors; when enabled, OAuth buttons appear and callback routes map to existing/provisioned `OperatorIdentity` records without allowing arbitrary public sign-ups.
- **AC-10 (Clean Arch & DDD Compliance):** Given `services/identity`, `apps/dashboard`, and `packages/auth`, `pnpm arch:check` and `pnpm test:arch` pass with zero cross-service imports, zero DB imports in `apps/dashboard`, 4-layer Clean Arch in `services/identity`, and isolated `auth` DB schema.
- **AC-11 (Offline Mock Mode):** Given `PROVIDER_MODE=mock`, `services/identity`, `@cilqe/auth`, and `apps/dashboard` run completely offline with deterministic test accounts and fixture Ed25519 keys.
- **AC-12 (Full Verification & E2E):** Given all changes implemented, `pnpm verify` passes with exit code `0` and Playwright E2E tests verify login redirect, sign-in as `operator` vs `admin` vs `viewer`, RBAC UI restrictions, and sign-out.

---

## 6. Beads Decomposition Checklist (Create Upon Spec Approval)

- [ ] Create Beads Epic linked to `specs/features/002-dashboard-auth/spec.md` (`bd create --type epic --spec-id ...`)
- [ ] **Bead 1 (Contracts & `@cilqe/auth`):** Add `contracts/jsonschema/auth.json`, `contracts/openapi/identity.yaml`, AsyncAPI auth events, run `pnpm contracts:codegen`, and implement `packages/auth` (`verifyInternalJwt`, `requireRoles`, `createFastifyAuthGuard`, offline test helpers)
- [ ] **Bead 2 (`services/identity`, blocked by Bead 1):** Scaffold 4-layer Clean Architecture `services/identity` with Better Auth, Drizzle `auth` schema (`init-schemas.sql` + migrations), EdDSA internal JWT minting + JWKS, admin user/role/Slack endpoints, bootstrap admin seed, and `InMemory` mock store
- [ ] **Bead 3 (Consumer Integration, blocked by Bead 1, 2):** Wire `@cilqe/auth` guard + RBAC matrix into `services/catalog-templates` (replacing temporary actor header fallback)
- [ ] **Bead 4 (`apps/dashboard` Auth & Admin UI, blocked by Bead 1, 2, 3):** Implement Next.js Middleware, `/api/auth/[...all]` & authenticated BFF proxies, `/login`, header session bar, and `/admin/users` RBAC page + Playwright auth E2E tests
- [ ] **Bead 5 (QA Verification, blocked by Bead 3, 4):** Run `qa-verify` traceability against `AC-01`–`AC-12`, security/anti-spoofing tests, and full `pnpm verify`
