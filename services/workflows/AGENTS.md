# `workflows` Service Rules (Temporal)

Durable orchestration worker for Pipeline A (Supply + HITL) and Pipeline B (Merchandising + Omnichannel Campaigns).

## Temporal Determinism Rules
- `src/workflows/` runs inside Temporal's deterministic V8 isolate: **NEVER** import `node:fs`, `node:http`, `node:crypto`, `Math.random()`, `Date.now()` (outside workflow runtime), or external SDKs inside `src/workflows/`.
- Always use `@temporalio/workflow` primitives (`condition`, `sleep`, `uuid4`, `patched`, `defineSignal`, `defineQuery`, `proxyActivities`).
- All workflow inputs, signals, queries, and activity signatures MUST come from `@cilqe/temporal-contracts`.

## HITL & Versioning Invariants
- Long-lived HITL wait loops must support versioned signals/updates and reminder timers without breaking in-flight executions.
- Any modification to an existing workflow's execution path requires `patched(...)` or replay verification against sanitized histories in `fixtures/histories/`.

## Verification
- Bundle determinism + activity tests: `pnpm --filter @cilqe/workflows test`
