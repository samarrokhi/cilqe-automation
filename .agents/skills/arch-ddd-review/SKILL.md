---
name: arch-ddd-review
description: >-
  Use this skill to audit a service, contract, or pull request for Clean
  Architecture dependency compliance, DDD bounded-context isolation, ACL
  containment, and ubiquitous language consistency.
---

# Clean Architecture & DDD Audit Checklist

Run this review before approving cross-service or new-service changes.

## Checklist
1. **Ubiquitous Language:** Do type, table, event, and endpoint names match [glossary.md](../../../specs/domain/glossary.md)?
2. **Dependency Rule:** Does `src/domain/` contain zero imports from `application/`, `infrastructure/`, `interfaces/`, frameworks, or `node:fs`/`http`?
3. **Bounded Context Isolation:** Does the service have zero imports from sibling `services/*`, and own a dedicated PostgreSQL schema (`pgSchema('<ctx>')`)?
4. **ACL Containment:** Are Shopify, Gelato, Slack, S3, and social SDKs confined to `src/infrastructure/adapters/`?
5. **ADL Alignment:** Do `adl/` files reflect all new or modified services, ACLs, DB schemas, and coupling edges per [adl-architecture](../adl-architecture/SKILL.md)?
6. **Automated Gate:** Run `pnpm arch:check && pnpm test:arch` and verify zero violations.
