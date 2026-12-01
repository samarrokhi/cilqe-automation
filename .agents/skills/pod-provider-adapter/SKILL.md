---
name: pod-provider-adapter
description: >-
  Use this skill when integrating or updating an external POD provider or
  channel adapter (Gelato, Shopify, Slack, LinkedIn, Instagram) behind an
  Anti-Corruption Layer with sanitized fixtures and 3-mode safety guards.
---

# POD Provider & Channel Adapter SOP

External vendor SDKs and DTOs must never leak into `domain/` or `application/`.

## Steps

1. **Isolate Behind an ACL Adapter:**
   - Place all SDK imports (`@shopify/*`, `@slack/*`, `@aws-sdk/*`) and external HTTP clients strictly inside `services/<svc>/src/infrastructure/adapters/<provider>/`.
   - Define a dedicated `mapper.ts` translating vendor payloads to/from internal domain inputs.
2. **Enforce 3-Mode Safety & Idempotency:**
   - Read `resolveProviderConfig()` from `@cilqe/observability` (`PROVIDER_MODE=mock|sandbox|live`, `DRY_RUN_PUBLISH`).
   - Require an explicit deterministic idempotency key on every mutating outbound request.
   - Respect vendor limits (e.g., Slack 3-second ack rule, Shopify GraphQL cost throttling).
3. **Capture Sanitized Fixtures & Tests:**
   - Store sanitized real/representative vendor payloads (including error/429 cases) in `services/<svc>/fixtures/`.
   - Write mapper and adapter tests covering happy path, malformed payloads, and `mock` / `DRY_RUN_PUBLISH` behavior.
4. **Verify:**
   - Run `pnpm arch:check` (confirming `acl-isolation` passes) and `pnpm --filter @cilqe/<svc> test`.
