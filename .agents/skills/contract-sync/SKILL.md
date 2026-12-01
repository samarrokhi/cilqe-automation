---
name: contract-sync
description: >-
  Use this skill whenever adding or modifying OpenAPI, AsyncAPI, or JSON Schema
  contracts to lint schemas, regenerate packages/generated-types, and verify
  zero drift or consumer type breaks.
---

# Contract-First Codegen & Sync

`contracts/` is the single source of truth for cross-service APIs, events, and shared DTOs. Never edit `packages/generated-types/src/` by hand.

## Steps

1. **Edit Source Contracts:**
   - HTTP endpoints: `contracts/openapi/<service>.yaml` (OpenAPI 3.1)
   - Domain integration events: `contracts/asyncapi/events.yaml` (AsyncAPI 3.0)
   - Shared domain DTOs & enums: `contracts/jsonschema/domain-primitives.json`
2. **Lint Contracts:**
   - Run `pnpm contracts:lint` to verify YAML/JSON syntax, OpenAPI/AsyncAPI structure, and AJV schema compilation.
3. **Regenerate Types & Validators:**
   - Run `pnpm contracts:codegen` to emit TypeScript types and AJV validators into `packages/generated-types/src/`.
   - If new JSON Schema definitions were added, update [codegen.mjs](../../../scripts/codegen.mjs) to export their runtime validator if needed.
4. **Verify Zero Drift & Downstream Consumers:**
   - Run `pnpm contracts:check && pnpm typecheck` to confirm generated output matches `contracts/` and all services plus `apps/dashboard` compile cleanly.
