# `cilqe-automation` Engineering & Agentic Rules

TypeScript-first monorepo (`pnpm` + `Turborepo`) for Print-on-Demand (POD) & Merchandising automation (Shopify, Gelato, Slack HITL, Temporal, Next.js).

## 1. Repository Map
- `specs/` — Domain docs (`specs/domain/`), product strategy & MVP roadmap (`specs/product/`), ADRs (`specs/architecture/`), feature/platform specs (`specs/features/`, `specs/platform/`).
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
- **Standard 6-Step Loop:**
  1. **Brief (`specs/product/`):** Run `bd ready` + `bd show <id>`. Before claiming or coding, explain what the task is for—referencing the relevant goal/section in `specs/product/` (`mvp-roadmap.md`, `vision-and-strategy.md`, `business-plan-reference.md`) and `specs/domain/` (`brand-playbook.md`, `invariants.md`)—plus its acceptance criteria and what it unblocks.
  2. **Claim:** `bd update <id> --claim`.
  3. **Implement:** Follow Contract-First SDD (`contracts/` -> `pnpm contracts:codegen`; update `adl/` when boundaries change) and add/update tests covering the task's acceptance criteria.
  4. **Code & Architecture Review:** Inspect `git diff` against domain invariants, `PROVIDER_MODE=mock` / `DRY_RUN_PUBLISH=true` safety, and Clean Architecture / DDD / ACL rules (invoke `arch-ddd-review` for service, contract, or ADL changes).
  5. **Verify & QA:**
     - *Docs-only tasks:* Run `pnpm test:harness` (plus `pnpm test:arch` if harness/structure changed) and check relative links.
     - *Code / contract / UI tasks:* Run targeted tests + full `pnpm verify`; if `apps/dashboard` changed, also run Playwright E2E (`pnpm --filter @cilqe/dashboard test:e2e`). Before closing an epic or feature PR, run `qa-verify` (spec `AC-xx` traceability + adversarial edge-case check).
  6. **Close & Hand Off:** Run `bd close <id>` only after verification passes; commit `.beads/issues.jsonl` alongside task changes (auto-exported on every `bd` write via `.beads/config.yaml`; run `bd export -o .beads/issues.jsonl` manually if needed); report exact commands/results, changed files, and the next `bd ready` task.
- **Cross-Machine Ledger Sync (`.beads/issues.jsonl`):**
  - `.beads/issues.jsonl` is tracked in Git (`export.auto: true`, `interval: 0s`, `import.path: issues.jsonl`).
  - On a fresh clone or after `git pull`, `.agents/hooks/session-start-beads.mjs` automatically runs `bd bootstrap --yes` (fresh clone) or `bd import` (updated JSONL) before reading `bd ready`.
  - For manual CLI usage outside an agent session: run `bd bootstrap --yes` on a fresh clone, or `bd import` after `git pull`.
- **Trigger-Gated Deferred Epics:** Never un-defer `status=deferred` roadmap epics without explicit user confirmation that the business trigger in `specs/product/mvp-roadmap.md` has been met; when unlocked, author `spec.md` via `spec-author` before decomposing child tasks.
- *Sandbox note:* If `$HOME` is read-only when running `bd`, set `DOLT_ROOT_PATH=/tmp/cilqe-dolt-home` and `--sandbox`.

## 4. 2-Tier Harness Policy
- **Spec + Test Required (Tier 1):** Changing `.agents/hooks.json`, `.dependency-cruiser.cjs`, `adl/`, skills, CI, or Beads conventions requires updating `specs/` and `tests/harness/` or `tests/architecture/`.
- **Direct Edit Allowed (Tier 2):** Minor wording fixes or appending learned domain quirks (e.g., via `/learn`) to service `AGENTS.md` or `domain/` docs.

## 5. Verification Commands
- Regenerate contracts: `pnpm contracts:codegen`
- Full verification gate: `pnpm verify` (contracts lint & drift check, ESLint, `arch:check`, typecheck, build, unit/arch/harness tests)
