---
name: qa-verify
description: >-
  Use this skill before closing a feature or PR to run independent spec
  traceability checks, adversarial edge-case verification, the full pnpm verify
  suite, and Playwright E2E checks for dashboard changes.
---

# Independent QA & Spec Traceability Verification

Do not treat a green compile as sufficient. Verify every acceptance criterion and failure mode in the active `spec.md`.

## Steps

1. **Spec Traceability Audit:**
   - Read the target `specs/features/<id>/spec.md` (or `specs/platform/...`) and list every `AC-xx` criterion and failure mode.
   - Confirm each `AC-xx` maps to at least one automated unit, workflow, HTTP `inject()`, or E2E test.
   - Confirm any load-bearing architectural change introduced by the feature is reflected in `adl/` per [adl-architecture](../adl-architecture/SKILL.md).
2. **Adversarial Edge-Case Check:**
   - Verify boundary cases: `< 300` DPI rejection, stale HITL `ReviewVersion` clicks, duplicate webhooks, `PROVIDER_MODE=mock` / `DRY_RUN_PUBLISH=true` enforcement, and partial channel publish failures.
3. **Run Full Verification Suite:**
   - Run `pnpm verify` (`contracts:lint`, `contracts:check`, `lint`, `arch:check`, `typecheck`, `build`, `test:unit`, `test:arch`, `test:harness`).
4. **Dashboard E2E (When `apps/dashboard` Changed):**
   - Run `pnpm --filter @cilqe/dashboard test:e2e` against the running dashboard server and inspect rendered UI states.
5. **Report Accurately:**
   - Report exact commands run, observed pass/fail counts, and any skipped or environment-gated checks.
