# ADR 0011: Architecture Definition Language (ADL) & Fitness Governance

- **Status:** Accepted
- **Date:** 2026-12-12
- **Related Spec:** [0001-monorepo-and-harness](file:///home/samarrokhi/Projects/cilqe-automation/specs/platform/0001-monorepo-and-harness/spec.md)

## Context

`cilqe-automation` already captures architectural *rationale* in ADRs (`specs/architecture/`), interface payloads in OpenAPI/AsyncAPI/JSON Schema contracts (`contracts/`), and static dependency boundaries in `.dependency-cruiser.cjs` and `tests/architecture/architecture.test.ts`. However, there was no single, human- and AI-agent-readable structural blueprint stating the current load-bearing system topology, bounded-context layering, database ownership, quanta/communication coupling, and operational capabilities in one place.

Following Mark Richards and Neal Ford's *Architecture as Code* approach (`adl-ref.pdf`), an Architecture Definition Language (ADL) uses structured pseudocode with intentionally no rigid compiler grammar so that:

1. **Humans** read concise architecture definitions that do not rot like static diagrams.
2. **AI agents** consume `adl/` as architectural context when implementing features and update `adl/` on the go whenever load-bearing boundaries change.
3. **Deterministic fitness functions** remain the highest-trust enforcement layer, interpolated from and bidirectionally checked against `adl/`.

## Decision

1. **Adopt Richards & Ford ADL Syntax in `adl/`:**
   - Root system topology: `adl/system.adl`
   - Bounded context / service structures: `adl/structure/<service>.adl`
   - Data topology & schema/storage ownership: `adl/data/database-topology.adl` (databases declared at system level, ownership via `ASSERT(...)`, never nested under services)
   - Static coupling, quanta, communication & sagas: `adl/coupling/integration-coupling.adl`
   - Quantified architectural capabilities & safety invariants: `adl/capabilities/architectural-capabilities.adl` (kept separate from static coupling because capabilities change for different reasons)
2. **Guard Load-Bearing Elements Only:** `adl/` captures bounded contexts, 4-layer Clean Architecture boundaries, ACL isolation, database schema ownership, inter-service communication edges, sagas, and key quantified invariants—never internal entity lists, full DTO schemas (which live in `contracts/`), or connection strings.
3. **Evergreen Skill Integration (`adl-architecture`):** Create `.agents/skills/adl-architecture/` with a full syntax cheatsheet and wire it into `AGENTS.md`, `spec-author`, `scaffold-service`, `arch-ddd-review`, and `qa-verify` so `adl/` stays synchronized as new features are built.
4. **Bidirectional Empirical Fitness Checks (`tests/architecture/adl.test.ts` & `.dependency-cruiser.cjs`):**
   - Enforce ADL lexical conventions (4-space indentation, zero tabs, balanced `FOREACH ... DO`/`END`, `ASSERT(` spacing, `DEFINE CONST ... =`, no `IS ONLY DEPENDENT ON`, no nested `DEFINE DATABASE`, no leaked connection strings).
   - Enforce bidirectional sync across `services/`, `packages/`, `apps/`, `adl/structure/*.adl` adapter/component paths, `adl/coupling/integration-coupling.adl` quantum membership, owner-matched `pgSchema(...)` + Drizzle SQL migration schema isolation, `INV-AUTH-01` (`INTERNAL_JWT_PRIVATE_KEY` restricted to `services/identity`), and test assertion integrity (no tautologies or assertionless test files).
   - Enforce per-adapter ACL scoping (`better-auth-acl-only`, `genai-acl-only`, `storage-acl-only`, `sharp-acl-only`), `better-auth`/`jose` layering guards, `dashboard-no-db-or-provider-sdks`, and `workflows-deterministic-isolation` in `.dependency-cruiser.cjs` with negative fixtures in `tests/architecture/negative-fixtures/`.

## Alternatives Considered

- **Diagram-only DSL (Structurizr / LikeC4):** Great for C4 visualization, but adds a separate toolchain and does not naturally express behavioral/data/capability assertions for AI agents in plain structured pseudocode.
- **YAML-only manifest + JSON Schema:** Machine-parseable, but less expressive for architectural assertions (`ASSERT(...)`), quanta, sagas, and human/agent readability compared to Richards & Ford ADL pseudocode paired with deterministic TypeScript fitness tests.

## Consequences & Guardrails

- **Positive:** Single concise architectural map for both humans and coding agents; automated drift detection between `adl/` and the live monorepo; negative-fixture validation ensures ADL checks catch real violations.
- **Trade-offs:** Any PR adding or changing a service, shared package, app, DB schema, provider ACL, or saga must update `adl/` in the same change.
- **Enforcement:**
  - [tests/architecture/adl.test.ts](file:///home/samarrokhi/Projects/cilqe-automation/tests/architecture/adl.test.ts) (lexical rules, bidirectional code/DB/quantum/adapter sync, `INV-AUTH-01`, test integrity, and negative fixtures via `pnpm test:arch`)
  - [.dependency-cruiser.cjs](file:///home/samarrokhi/Projects/cilqe-automation/.dependency-cruiser.cjs) & [tests/architecture/architecture.test.ts](file:///home/samarrokhi/Projects/cilqe-automation/tests/architecture/architecture.test.ts) (Clean Arch, per-adapter ACL isolation, dashboard SDK bans, workflow determinism, and negative fixtures)
  - [tests/harness/harness.test.ts](file:///home/samarrokhi/Projects/cilqe-automation/tests/harness/harness.test.ts) (skill validation and `AGENTS.md` context budget under Tier-1 harness policy)
