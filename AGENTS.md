# `cilqe-automation` Engineering & Agentic Rules

TypeScript-first monorepo (`pnpm` + `Turborepo`) for Print-on-Demand (POD) & Merchandising automation (Shopify, Gelato, Slack HITL, Temporal, Next.js).

## 1. Repository Map
- `specs/` — Domain glossary (`specs/domain/`), ADRs (`specs/architecture/`), feature/platform specs (`specs/features/`, `specs/platform/`).
- `adl/` — Architecture Definition Language files (Richards/Ford syntax) describing load-bearing structure, data ownership, coupling, and capabilities.
- `contracts/` — Machine-readable source of truth (`openapi/`, `asyncapi/`, `jsonschema/`).
- `packages/` — Thin shared libraries (`generated-types/`, `domain-primitives/`, `temporal-contracts/`, `observability/`).
- `services/` — Independently deployable bounded contexts (`catalog-templates/`, `workflows/`).
- `apps/` — Frontend surfaces (`dashboard/`).
- `tests/` — Architecture fitness (`tests/architecture/`) and agentic harness (`tests/harness/`) tests.

## 2. Non-Negotiable Architecture Laws
1. **Contract-First SDD:** Never write service/UI code for new endpoints, events, or DTOs before updating `specs/` and `contracts/` and running `pnpm contracts:codegen`.
2. **Generated Code Is Read-Only:** Never manually edit `packages/generated-types/src/` (blocked by hook). Always update `contracts/` and regenerate.
3. **Clean Architecture (4 Layers):** Inside domain services (`services/<svc>/src/`), dependencies flow strictly inward: `interfaces` & `infrastructure` -> `application` -> `domain`. `domain/` has zero I/O or framework imports.
4. **DDD Bounded Contexts & ACLs:** Never import across `services/*` or from `services/*` into `apps/dashboard`. Isolate third-party SDKs (`@shopify/*`, `@slack/*`, `@aws-sdk/*`, Gelato) inside `infrastructure/adapters/` via Anti-Corruption Layers.
5. **DB & Provider Safety:** One Postgres schema per bounded context (`auth`, `creative`, `merchandising`, etc.). Default `PROVIDER_MODE=mock` and `DRY_RUN_PUBLISH=true`.
6. **Architecture-as-Code (ADL):** Features that add or alter load-bearing boundaries (new service, DB schema, provider ACL, workflow/saga, or shared package) must update `adl/` in the same change via the `adl-architecture` skill.

## 3. Execution Ledger (Beads `bd`)
- Use `specs/` + `contracts/` for intent and schemas; use **Beads (`bd`)** for multi-step/cross-service task execution (no `tasks.md` files).
- Standard loop: `bd ready` -> `bd update <id> --claim` -> implement + verify -> `bd close <id>`.
- *Sandbox note:* If `$HOME` is read-only when running `bd`, set `DOLT_ROOT_PATH=/tmp/cilqe-dolt-home` and `--sandbox`.

## 4. 2-Tier Harness Policy
- **Spec + Test Required (Tier 1):** Changing `.agents/hooks.json`, `.dependency-cruiser.cjs`, `adl/`, skills, CI, or Beads conventions requires updating `specs/` and `tests/harness/` or `tests/architecture/`.
- **Direct Edit Allowed (Tier 2):** Minor wording fixes or appending learned domain quirks (e.g., via `/learn`) to service `AGENTS.md` or `domain/` docs.

## 5. Verification Commands
- Regenerate contracts: `pnpm contracts:codegen`
- Full verification gate: `pnpm verify` (contracts lint & drift check, ESLint, `arch:check`, typecheck, build, unit/arch/harness tests)
