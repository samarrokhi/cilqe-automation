---
name: scaffold-service
description: >-
  Use this skill when creating a new microservice under services/ to stamp out
  the standard 4-layer Clean Architecture layout, Fastify server, Drizzle
  schema isolation, AGENTS.md, Dockerfile, and Vitest suite.
---

# Scaffold Clean Architecture Service

All domain microservices mirror [catalog-templates](../../../services/catalog-templates/AGENTS.md) so architecture boundaries, logging, and testing stay uniform.

## Steps

1. **Check Bounded Context & DB Schema:**
   - Confirm the new service owns a distinct bounded context in [glossary.md](../../../specs/domain/glossary.md) and its own PostgreSQL schema in [init-schemas.sql](../../../infra/postgres/init-schemas.sql).
2. **Create Service Skeleton (`services/<name>/`):**
   - Required top-level files: `package.json`, `tsconfig.json`, `vitest.config.ts`, `Dockerfile`, `AGENTS.md`, `domain/`, `fixtures/`.
   - Required `src/` 4-layer Clean Architecture directories:
     - `src/domain/` (pure TS entities, aggregates, ports, events, pure `__tests__/`)
     - `src/application/` (use cases depending only on `domain/`)
     - `src/infrastructure/` (Drizzle `pgSchema('<name>')` repo + `adapters/<provider>/` ACL mappers)
     - `src/interfaces/` (Fastify `buildServer` + `/health` + `@cilqe/generated-types` validation)
3. **Update ADL Blueprint (`adl/`):**
   - Register the new service in `adl/system.adl`, create `adl/structure/<name>.adl`, and update `adl/data/database-topology.adl` and `adl/coupling/integration-coupling.adl` following [adl-architecture](../adl-architecture/SKILL.md).
4. **Register & Verify:**
   - Run `pnpm install` to link workspace dependencies.
   - Run `pnpm arch:check`, `pnpm test:arch`, `pnpm --filter @cilqe/<name> typecheck`, and `pnpm --filter @cilqe/<name> test` to verify all Clean Arch and structural fitness checks pass.
