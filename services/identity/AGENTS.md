# `identity` Service Rules

Bounded context for operator authentication, session management (Better Auth), short-lived `EdDSA` (`Ed25519`) internal JWT minting, JWKS publishing, and 3-role RBAC (`admin`, `operator`, `viewer`) with optional `slackUserId` linking.

## Domain Invariants
- **INV-AUTH-01:** Only `services/identity` possesses `INTERNAL_JWT_PRIVATE_KEY`. Downstream services verify short-lived (`<= 300s`) `EdDSA` JWTs via `@cilqe/auth` and never trust raw `X-Actor-Id` / `X-Actor-Roles` headers.
- **INV-AUTH-02:** Public self-registration is disabled (`ALLOW_PUBLIC_SIGNUP=false` by default). Operators are provisioned by an `admin` or idempotently via `BOOTSTRAP_ADMIN_EMAIL` / `BOOTSTRAP_ADMIN_PASSWORD`.
- Deactivating a user (`isActive: false`) or invoking `revoke-sessions` deletes all active sessions immediately.
- `slackUserId` is unique when non-null across all operator accounts.

## Clean Architecture & DDD Boundaries
- `src/domain/` is pure TypeScript — zero imports from Fastify, Drizzle, `pg`, `better-auth`, `jose`, or `node:fs`/`node:http`.
- `src/application/` depends only on `src/domain/` and `@cilqe/domain-primitives`.
- `better-auth` is strictly isolated inside `src/infrastructure/adapters/better-auth/`.
- Persistence owns PostgreSQL schema `auth` exclusively (`pgSchema('auth')`). No cross-schema SQL joins or foreign keys.
- `PROVIDER_MODE=mock` seeds deterministic local accounts (`admin@cilqe.local`, `operator@cilqe.local`, `viewer@cilqe.local`) using `InMemoryIdentityRepository` and mock Ed25519 keys from `@cilqe/auth`.

## Verification
- Service build & tests: `pnpm --filter @cilqe/identity build && pnpm --filter @cilqe/identity test`
- Architecture check: `pnpm arch:check`
