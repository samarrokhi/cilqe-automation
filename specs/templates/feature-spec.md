# Feature Spec <NNN>: <Feature Title>

- **Status:** Draft | In Review | Approved | Implemented
- **Owner:** <Name / Role>
- **Affected Bounded Contexts:** <e.g., catalog-templates, workflows, dashboard>
- **Beads Epic:** `<bd-id>`

---

## 1. Problem & Goal

Describe the user/business outcome, how it fits Pipeline A or Pipeline B, and explicit **Non-Goals**.

## 2. Ubiquitous Language & Domain Rules

- List terms used (must match `specs/domain/glossary.md`; propose updates if new terms are introduced).
- Reference affected invariants in `specs/domain/invariants.md`.
- Specify new Value Objects, Aggregates, or Domain Events.

## 3. Contract & Schema Changes

- **OpenAPI (`contracts/openapi/`):** Endpoints added/modified.
- **AsyncAPI (`contracts/asyncapi/`):** Events published/consumed.
- **JSON Schema (`contracts/jsonschema/`):** Shared DTO updates.
- **Temporal (`packages/temporal-contracts/`):** Workflow inputs, signals, queries, or activity interfaces.
- **Database Schema:** Service-local schema migrations (`<schema>.<table>`).

## 4. Edge Cases, Failure Modes & Provider Safety

- Idempotency strategy (webhook replays, duplicate Slack clicks, duplicate order/publish calls).
- Rate limits, timeouts, and retry/compensation behavior.
- `PROVIDER_MODE` (`mock` | `sandbox` | `live`) & `DRY_RUN_PUBLISH` handling.
- HITL revision/stale-version handling (if applicable).

## 5. Acceptance Criteria (Given / When / Then)

- **AC-01:** Given ..., when ..., then ...
- **AC-02:** Given ..., when ..., then ...

## 6. Beads Decomposition Checklist

- [ ] Spec approved and linked to Beads Epic (`bd create --type epic --spec-id ...`)
- [ ] Contract bead created first (blocks service/workflow/dashboard beads)
- [ ] Per-service / dashboard beads created with explicit `blocked-by` links
- [ ] QA verification bead created (blocked by implementation beads)
