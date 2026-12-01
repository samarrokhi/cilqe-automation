# Shopify & Gelato API Quirks Reference

## Gelato
- **Auth & Subdomains:** All Gelato requests use header `X-API-KEY: <key>`. Template endpoints live under `https://ecommerce.gelatoapis.com/v1/` while catalog & pricing endpoints live under `https://product.gelatoapis.com/v3/`.
- **Hybrid Template Ingestion:**
  - `GET https://ecommerce.gelatoapis.com/v1/templates/{templateId}` returns `templateName`, `title`, `description`, temporary S3 `previewUrl`, and `variants[]` (each with `id`, `productUid`, `variantOptions`, and `imagePlaceholders[]` containing `name`, `printArea`, `width`, `height`), **without** unit manufacturing cost.
  - Note: Gelato Ecommerce API has no bulk list-all-templates endpoint; operators provide `templateId`(s) for on-demand ingestion.
  - Enrich unit base cost via `GET https://product.gelatoapis.com/v3/products/{productUid}/prices?country={country}&currency={currency}`, deduplicating requests per unique `productUid` and selecting the `quantity === 1` tier (`Math.round(price * 100)` cents).
- **Expiring Preview URLs:** `previewUrl` links point to temporary Gelato S3 objects — always mirror into MinIO/S3 via `AssetMirrorPort` during ingestion.
- **Product UIDs & Placeholder Names:** Persist both `variants[].id` (`externalVariantId`), `productUid`, and `imagePlaceholders[].name` (`placeholderName`, e.g., `ImageFront`), which are required downstream for `POST /v1/stores/{storeId}/products:create-from-template`.
- **Dimensions:** Gelato `imagePlaceholders` specify `width` and `height` in millimeters (`mm`); convert via `mm / 25.4` and enforce `PrintDpi >= 300`.
- **Test/Sandbox Safety:** Never issue live print orders unless `PROVIDER_MODE=live` and `DRY_RUN_PUBLISH=false`.

## Shopify
- **GraphQL Rate Limits:** Shopify Admin GraphQL enforces a leaky-bucket cost budget (`extensions.cost.throttleStatus`). Batch variant updates and back off cleanly on `THROTTLED`.
- **Categories & SEO:** Map internal product categories to Shopify standard product taxonomy and validate title/handle uniqueness before publishing.
- **HITL Gate:** Only sync products that hold a verified `APPROVED` `ReviewDecision` for the active `ReviewVersion`.
