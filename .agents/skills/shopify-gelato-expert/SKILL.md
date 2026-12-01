---
name: shopify-gelato-expert
description: >-
  Use this skill when working on Shopify product/category sync, SKU naming,
  Gelato catalog/template mapping, or Gelato fulfillment/webhook integration.
---

# Shopify & Gelato Integration Expert

Guides storefront publishing (Shopify) and print catalog/fulfillment integration (Gelato) behind strict Anti-Corruption Layers.

## Core Rules
1. **ACL Isolation:** All Shopify and Gelato DTOs/clients live strictly inside `infrastructure/adapters/shopify/` and `infrastructure/adapters/gelato/`.
2. **SKU & Mapping Determinism:** Bind Shopify variants explicitly to `GelatoProductUid` + `BlankTemplate.id` so order routing never guesses print files.
3. **Idempotency & Rate Limits:** Respect Shopify GraphQL query cost budgets and supply deterministic idempotency keys on all Gelato and Shopify mutations.
4. **Reference Quirks:** Consult [api-quirks.md](./references/api-quirks.md) before modifying sync or fulfillment adapters.
