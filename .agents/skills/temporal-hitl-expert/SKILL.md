---
name: temporal-hitl-expert
description: >-
  Use this skill when authoring or modifying Temporal workflows, Signals,
  Queries, reminder timers, or Slack interactive HITL approval flows.
---

# Temporal & Slack HITL Expert

Ensures durable orchestration workflows remain deterministic, upgrade-safe, and tightly synchronized between `apps/dashboard` and Slack Block Kit.

## Core Rules
1. **Strict Determinism:** Never perform network, filesystem, or non-deterministic calls inside `services/workflows/src/workflows/`. Put all I/O in activities.
2. **Slack Is an Adapter, Not Source of Truth:** Persist `ReviewItem` + `ReviewVersion` in `staging-hitl`; Slack and Dashboard both call the same Decision API, which signals Temporal.
3. **Versioned Idempotency:** Every HITL signal/button payload carries `(reviewId, version)`. Stale clicks are rejected safely and Slack messages update via `chat.update`.
4. **Reference Patterns:** Consult [hitl-patterns.md](./references/hitl-patterns.md) for the 3-second Slack ack pattern, reminder timers, and replay tests.
