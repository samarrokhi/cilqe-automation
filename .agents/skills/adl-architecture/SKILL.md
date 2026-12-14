---
name: adl-architecture
description: >-
  Use this skill whenever adding or modifying load-bearing architectural
  boundaries (new service, DB schema, provider ACL, inter-service
  communication, Temporal workflow/saga, shared package, or capability
  threshold) to create, update, or audit Mark Richards & Neal Ford ADL files
  in adl/ and interpolate deterministic fitness functions.
---

# Architecture Definition Language (ADL) & Fitness Governance

`adl/` uses Mark Richards and Neal Ford's *Architecture as Code* ADL syntax (`adl-ref.pdf`) as a dual-reader architectural spec for both humans and AI agents. See [0011-architecture-definition-language-and-fitness-governance.md](../../../specs/architecture/0011-architecture-definition-language-and-fitness-governance.md) and [adl-syntax-cheatsheet.md](./references/adl-syntax-cheatsheet.md).

ADL is a **feedback framework, not a testing framework**: a failed `ASSERT(...)` or fitness test signals divergence between implementation and stated architecture. Resolve divergence intentionally by fixing the code, updating `adl/`, or documenting an explicit ADR exemption.

## When to Update ADL on the Go

Guard **load-bearing elements only**. Do not bloat `adl/` with volatile details.

| Change Type | Update `adl/`? | Target File(s) |
| :--- | :--- | :--- |
| New/removed service (`services/*`), app (`apps/*`), or shared package (`packages/*`) | **Yes** | [system.adl](../../../adl/system.adl), `adl/structure/<svc>.adl`, `adl/coupling/integration-coupling.adl` |
| New/changed Clean Arch layer or provider ACL (`src/infrastructure/adapters/*`) | **Yes** | `adl/structure/<svc>.adl` |
| New/changed Postgres schema (`pgSchema`), object store, or cache ownership | **Yes** | `adl/data/database-topology.adl` |
| New/changed inter-service communication, Temporal saga, or contract link | **Yes** | `adl/coupling/integration-coupling.adl` |
| New/changed operational capability or safety threshold (DPI, JWT TTL, `PROVIDER_MODE`) | **Yes** | `adl/capabilities/architectural-capabilities.adl` |
| Internal entities, use-case logic, UI tweaks, bug fixes, DTO field changes | **No** | Use `specs/features/` and `contracts/` |

## 5-Step Update-on-the-Go Workflow

1. **Specify & Name Directories First:** Align with `specs/` and `contracts/`, name physical directories first, then match ADL `AS <physical-name>` to the real paths and schema names.
2. **Update Affected `.adl` File(s):** Keep static coupling (`adl/coupling/`) separate from quantified capabilities (`adl/capabilities/`). Declare databases at system level in `adl/data/database-topology.adl`, never nested under services.
3. **Interpolate Deterministic Fitness Functions:** Whenever you add a new load-bearing constraint in `adl/`, translate it into deterministic checks in `.dependency-cruiser.cjs` or [adl.test.ts](../../../tests/architecture/adl.test.ts).
4. **Test Both Passing and Failing Cases:** Before trusting any new interpolated fitness check, validate it against both a compliant fixture and a negative fixture.
5. **Verify End-to-End:** Run `pnpm test:arch && pnpm verify` and resolve any divergence before closing the task.

## Non-Negotiable Syntax & Pitfall Checklist

- **Indentation:** 4 spaces per containment level, **never tabs**.
- **Keywords & Reserved Nouns:** Always **UPPERCASE** (`DEFINE`, `ASSERT`, `AS`, `WITHIN`, `FOR`, `TO`, `BETWEEN`, `AND`, `USING`, `FOREACH`, `IN`, `DO`, `END`, `CONST`, `CLASSES`, `COMPONENTS`, `SERVICES`, `LAYERS`, `LIBRARIES`, `DOMAINS`, `SUBDOMAINS`, `TEAM MEMBERS`, `PERSONS`, `AGENTS`).
- **Assertions:** Write `ASSERT(...)` with **no space** before `(`. Align continuations under the text after `ASSERT(` or `DEFINE `.
- **Constants:** `DEFINE CONST NAME = value` uses `=`, never `AS`.
- **No `IS ONLY DEPENDENT ON`:** Pair `IS DEPENDENT ON` with explicit `HAS NO DEPENDENCY ON` (avoid `ONLY`, which agents compile into exclusive rules blocking logging/standard libraries).
- **`IS DEPENDENT ON` is an existence claim:** At least one module/class uses the target—do not turn it into a "every class must depend on X" check.
- **No Leaked Details:** Never copy full OpenAPI/AsyncAPI schemas or `postgresql://` connection strings into ADL; use `USING` sparingly.
