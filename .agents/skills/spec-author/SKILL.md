---
name: spec-author
description: >-
  Use this skill when starting a new feature or platform change to author a
  spec.md from template, validate domain invariants, and decompose approved work
  into dependency-linked Beads tasks.
---

# Spec Authoring & Beads Decomposition

Every non-trivial feature or Tier-1 harness change begins with an approved specification in `specs/` before any service or dashboard implementation starts.

## Steps

1. **Check Ubiquitous Language & Invariants:**
   - Read [glossary.md](../../../specs/domain/glossary.md) and [invariants.md](../../../specs/domain/invariants.md).
   - Ensure all entity, event, and DTO names match the glossary or propose explicit additions.
   - When a feature introduces new UX/UI flows, pricing/merchandising mechanics, or product scope trade-offs, run product discovery or UX critique with [pod-principal-pm](../pod-principal-pm/SKILL.md) before locking `spec.md`.
2. **Draft `spec.md`:**
   - Copy [feature-spec.md](../../../specs/templates/feature-spec.md) to `specs/features/<NNN>-<slug>/spec.md`.
   - Fill out Problem & Non-Goals, Contract & Schema Changes, Edge Cases (idempotency, rate limits, `PROVIDER_MODE`, HITL version binding), and testable **Given / When / Then** Acceptance Criteria.
3. **Pressure-Test Before Locking:**
   - Check whether an ADR is needed using [adr.md](../../../specs/templates/adr.md).
   - Check whether the feature alters load-bearing architectural boundaries (new service, DB schema, provider ACL, workflow/saga, or communication edge) and note the required `adl/` update per [adl-architecture](../adl-architecture/SKILL.md).
   - Verify no acceptance criterion violates HITL approval, 300+ DPI print readiness, or merchandising lead-time invariants.
4. **Decompose Into Beads (`bd`) — Never `tasks.md`:**
   - Create an epic linked to the spec:
     `bd create "<Feature Title>" --type epic --spec-id specs/features/<NNN>-<slug>/spec.md`
   - Create contract bead first, then service/workflow/dashboard beads with `--deps blocked-by:<contractBeadId>`, and finally a QA verification bead blocked by implementation beads.
5. **Verify:**
   - Run `bd ready` to confirm the contract bead is unblocked and downstream beads wait on it.
   - Confirm `.beads/issues.jsonl` is updated (auto-exported on `bd` writes, or via `bd export -o .beads/issues.jsonl`) and staged with the spec/epic commit.
