# Shopify & Gelato API Quirks Reference

## Gelato
- **Product UIDs:** Gelato identifies physical blanks via composite `productUid` strings (dimensions, material, color, orientation). Always map through an ACL and persist the canonical UID on `BlankTemplate`.
- **Dimensions:** Gelato template specs are frequently expressed in millimeters (`widthMm`, `heightMm`); convert consistently (`mm / 25.4`) and verify against `PrintDpi >= 300`.
- **Test/Sandbox Safety:** Never issue live print orders unless `PROVIDER_MODE=live` and `DRY_RUN_PUBLISH=false`.

## Shopify
- **GraphQL Rate Limits:** Shopify Admin GraphQL enforces a leaky-bucket cost budget (`extensions.cost.throttleStatus`). Batch variant updates and back off cleanly on `THROTTLED`.
- **Categories & SEO:** Map internal product categories to Shopify standard product taxonomy and validate title/handle uniqueness before publishing.
- **HITL Gate:** Only sync products that hold a verified `APPROVED` `ReviewDecision` for the active `ReviewVersion`.
