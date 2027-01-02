# Platform Spec 0001: Monorepo & Spec-Driven Agentic Harness

- **Status:** Approved (Bootstrap Baseline)
- **Owner:** Platform / Architecture
- **Scope:** Monorepo structure, contract-first codegen, Clean Architecture & DDD guardrails, Temporal + Next.js + Fastify + Postgres/Drizzle/MinIO foundation, Beads execution ledger, and Agentic Harness (`.agents/`, `AGENTS.md`, `tests/harness/`).

---

## 1. Context & Problem Statement

`cilqe-automation` is an automated Print-on-Demand (POD) & Merchandising platform combining:
- **Pipeline A (Supply):** Blank POD templates -> artwork generation/batch processing -> multi-angle mockups + SEO copy -> HITL review -> Shopify + Gelato sync.
- **Pipeline B (Demand):** Calendar/milestone merchandising -> bundle proposals -> campaign asset generation -> HITL review -> omnichannel publishing (Website, LinkedIn, Instagram).

Because the repository will be developed heavily by autonomous coding agents alongside human domain experts, both the application architecture and the agentic harness must be spec-driven, modular, and mechanically enforced.

## 2. Architectural Decisions Locked In

1. **Workspace & Language:** TypeScript-first monorepo managed with `pnpm` workspaces (`pnpm@12.x`, Node `>=24`) and `Turborepo`, orchestrated solely via root `pnpm` scripts.
2. **Contract-First SDD:** `contracts/` (OpenAPI 3.1, AsyncAPI 3.0, JSON Schema) is the single source of truth for cross-boundary payloads. Typed models and AJV runtime validators are generated into `packages/generated-types/src/`, which is read-only to humans and agents.
3. **Microservices & Clean Architecture / DDD:** Services live under `services/*`, use Fastify for HTTP interfaces, Drizzle ORM (`pgSchema` per bounded context) for Postgres persistence, and strictly follow the 4-layer dependency rule (`interfaces` & `infrastructure` -> `application` -> `domain`). Cross-service imports are forbidden; external provider SDKs (`@shopify/*`, `@slack/*`, `@aws-sdk/*`, Gelato) are isolated inside `infrastructure/adapters/` via Anti-Corruption Layers (ACL).
4. **Durable Orchestration:** Temporal TypeScript SDK (`services/workflows`) orchestrates long-lived workflows and HITL pause/signal gates, sharing typed workflow/signal contracts via `packages/temporal-contracts`.
5. **Dashboard Shell:** `apps/dashboard` uses Next.js (App Router + Tailwind CSS) and consumes `@cilqe/generated-types` without importing any backend service code.
6. **Provider Safety Modes:** All external integrations enforce `PROVIDER_MODE=mock|sandbox|live` (default `mock`) and `DRY_RUN_PUBLISH` (`true` by default outside explicit live opt-in).
7. **Execution Ledger (Beads):** `specs/` + `contracts/` capture permanent intent and schemas; Beads (`bd`) tracks atomic task dependencies (`blocks` / `parent-child`), ready queues, and discovered follow-up tasks (replacing `tasks.md`). Task state is exported to git-tracked `.beads/issues.jsonl` (`export.auto: true`, `interval: 0s`, `import.path: issues.jsonl`) so fresh clones and `git pull`s automatically hydrate/sync the local embedded Dolt DB across machines. Every task follows the 6-step loop in `AGENTS.md` §3: **Brief** (citing `specs/product/` and `specs/domain/`), **Claim**, **Implement**, **Code & Architecture Review** (`arch-ddd-review`), **Verify & QA** (`pnpm verify`, Playwright E2E for dashboard changes, and `qa-verify` before closing epics/PRs), and **Close & Hand Off**. Trigger-gated roadmap epics marked `status=deferred` stay deferred until explicit user confirmation that the business trigger in `specs/product/mvp-roadmap.md` is met.
8. **2-Tier Harness Governance Policy:**
   - **Tier 1 (Spec/ADR + Fitness Test Required):** Bootstrapping, modifying `.agents/hooks.json`, changing `.dependency-cruiser.cjs` / Clean Arch boundaries, adding/removing skills, or altering CI/Beads contracts.
   - **Tier 2 (Direct Edit Allowed):** Minor wording clarifications and appending newly learned domain quirks (e.g., via `/learn`) to service `AGENTS.md` or `domain/` docs, verified by existing `tests/harness/`.

## 3. Acceptance Criteria (Given / When / Then)

- **AC-01 (Workspace & Scripts):** Given a clean checkout with Node 24 and pnpm 12, when `pnpm install` completes, all root verification scripts (`contracts:lint`, `contracts:check`, `lint`, `arch:check`, `typecheck`, `build`, `test`) are defined and executable.
- **AC-02 (Contract Codegen & Drift Prevention):** Given schemas in `contracts/` (`jsonschema`, `openapi`, `asyncapi`), when `pnpm contracts:codegen` runs, typed interfaces and AJV validators are emitted into `packages/generated-types/src/`, and `pnpm contracts:check` fails if generated files differ from `contracts/`.
- **AC-03 (Clean Architecture & DDD Enforcement):** Given `.dependency-cruiser.cjs`, when `pnpm arch:check` runs on the monorepo, it passes with 0 violations; when run against intentional violations (domain->infra, cross-service import, ACL leak outside `infrastructure/adapters/`), it fails and reports the exact rule names.
- **AC-04 (Service Structural Fitness):** Given any Clean Architecture service under `services/*`, `tests/architecture` verifies it contains `AGENTS.md`, `Dockerfile`, and all four layers (`src/domain`, `src/application`, `src/infrastructure`, `src/interfaces`).
- **AC-05 (Reference Service `catalog-templates`):** Given `services/catalog-templates`, domain invariants (`PrintDpi >= 300`, valid `PrintCoordinates`), Drizzle `catalog` schema, Gelato ACL mapper against `fixtures/gelato-blank-mug.json`, and Fastify routes (`/health`, `/v1/blank-templates`) pass unit and `app.inject()` HTTP tests offline.
- **AC-06 (Temporal Workflow Harness):** Given `services/workflows`, `CatalogReadinessWorkflow` bundles cleanly with Temporal's `bundleWorkflowCode` (confirming determinism) and activities pass `MockActivityEnvironment` unit tests offline.
- **AC-07 (Dashboard Shell):** Given `apps/dashboard`, `pnpm build` compiles the Next.js App Router + Tailwind shell cleanly offline, importing types from `@cilqe/generated-types`, and includes a Playwright smoke test configuration.
- **AC-08 (Local Infra & CI):** Given `infra/docker-compose.yml` and `.github/workflows/ci.yml`, Postgres (schema-isolated via `init-schemas.sql`), MinIO, and Temporal dev server are defined for local dev, and CI executes `pnpm verify`.
- **AC-09 (PreToolUse Hook Guard):** Given `.agents/hooks/pre-tool-guard.mjs`, when invoked with a `write_file` or `edit_file` targeting `packages/generated-types/src/*`, or a destructive shell command (`git push --force`, `rm -rf /`, etc.), it outputs `{"decision":"deny",...}`; valid edits/commands return `{"decision":"allow"}`.
- **AC-10 (SessionStart Hook Safety & JSONL Sync):** Given `.agents/hooks/session-start-beads.mjs`, when `.beads` exists and `bd` is available: (a) on a fresh clone with `.beads/issues.jsonl` and no local Dolt DB, it auto-bootstraps via `bd bootstrap --yes --sandbox` and caches the JSONL SHA-256 hash in `.beads/export-state/jsonl-sync-hash`; (b) on an existing clone whose `.beads/issues.jsonl` hash changed, it runs `bd import --sandbox` and updates the cached hash; (c) when the JSONL hash is unchanged, it skips `import`; and (d) it then injects ready beads. When `.beads` or `bd` is missing, it exits `0` with `{}` without blocking the session.
- **AC-11 (Stop Hook Loop Prevention):** Given `.agents/hooks/stop-verify.mjs`, when `continuationActive` is `true` or `terminationReason` is not `NO_TOOL_CALL`, it immediately returns `{"decision":"allow"}` to prevent infinite continuation loops.
- **AC-12 (Skills & Context Budget Hygiene):** Given `.agents/skills/*/SKILL.md` (all 11 governed workspace skills, including `pod-principal-pm`), every skill has valid YAML frontmatter matching its folder name and valid relative links, and every `AGENTS.md` file in the repository is under `12,000` bytes.
- **AC-13 (Beads Execution Loop & Quality Gates):** Given root `AGENTS.md` §3, it documents the mandatory 6-step Beads execution loop: product-context brief referencing `specs/product/`, `bd update <id> --claim`, contract-first implementation with tests, code/architecture review (`arch-ddd-review`), verification/QA gate (`pnpm verify`, `qa-verify`, and Playwright E2E for dashboard changes), `bd close <id>` handoff, and the guard protecting `status=deferred` trigger-gated roadmap epics.
- **AC-14 (Tracked Beads JSONL Ledger):** Given `.beads/config.yaml`, `export.auto: true`, `export.path: issues.jsonl`, and `import.path: issues.jsonl` are enabled; `.beads/issues.jsonl` exists, is tracked by Git, and contains valid JSON lines with string `id` fields; and `AGENTS.md` §3 documents committing `.beads/issues.jsonl` alongside task changes plus `bd bootstrap` / `bd import` sync commands.
