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
- **Product Catalog API v3 (`product.gelatoapis.com/v3`):**
  - `GET /v3/catalogs` returns `{ data: Array<{ catalogUid, title, productAttributes }>, pagination }`.
  - `GET /v3/catalogs/{catalogUid}` returns `productAttributes[].values` as an array for most attributes, **except** `ProductModel`, which is an object map `{ [key]: { productAttributeValueUid, title } }` — normalize both shapes in `GelatoCatalogMapper`.
  - `POST /v3/catalogs/{catalogUid}/products:search` accepts `{ attributeFilters, limit, offset }` (hard `limit <= 100` cap — HTTP `400` if higher) and returns flat individual SKUs (`products[]`) plus faceted `{ hits: { attributeHits, availabilityHits } }`. Always default `ProductStatus: ['activated']` when not explicitly filtered, and sum **only** the requested `ProductStatus` keys in `hits.attributeHits.ProductStatus` because Gelato still includes `deprecated`/`deactivated` counts in the hit map. Paginating grouped Product Families requires progressive multi-batch SKU scanning and deduplication (`GelatoCatalogAdapter` `familyIndexCache`).
  - **No Product Images on Catalog v3:** Unlike Ecommerce API v1 templates (`previewUrl`), `products:search` and `GET /v3/products/{uid}` return no photo URLs (`contentAreas: []`, `productTypeUid: null`). Render color-tinted category studio silhouettes (`Color HEX Code`) unless a real template `previewUrl` is attached.
  - **Attributes & Sentinel Quirks:** Unbranded garments use `"none"` for `ApparelManufacturer`/`ApparelManufacturerSKU`; combo sizes arrive hyphenated (`s-m`, `l-xl`); `MugMaterial` defines distinct drinkware product lines (ceramic, porcelain, enamel, stainless steel) rather than color variants. Public Gelato catalog URLs live under `https://www.gelato.com/c/{slug}` (fallback `https://www.gelato.com/product-catalog`), not `/products/{slug}`.
  - `dimensions` values on `GET /v3/products/{productUid}` and `products:search` are string-typed (`{ value, measureUnit }`) and mix physical sizes with metadata (`Color HEX Code` vs `Colorhexcodetmpnew`, `Primary fabric type` vs `Primaryfabrictype`, `GSM` vs `Gsm`, `-1` sentinel when unknown).
  - **Cloudflare User-Agent Gate:** Cloudflare rejects bare scripted HTTP clients with `403 Error 1010 (browser_signature_banned)`. Always include a standard `User-Agent` header (e.g., `cilqe-automation/0.1`) on Gelato `fetch` calls.
  - **Raw Products vs. Store Templates Downstream:** `POST /v1/stores/{storeId}/products:create-from-template` requires a Gelato Template ID and cannot use raw `productUid`s directly; raw-originated products publish via Shopify Admin GraphQL and fulfill via `POST https://order.gelatoapis.com/v4/orders` using `productUid`.
- **Test/Sandbox Safety:** Never issue live print orders unless `PROVIDER_MODE=live` and `DRY_RUN_PUBLISH=false`.

## Shopify
- **GraphQL Rate Limits:** Shopify Admin GraphQL enforces a leaky-bucket cost budget (`extensions.cost.throttleStatus`). Batch variant updates and back off cleanly on `THROTTLED`.
- **Categories & SEO:** Map internal product categories to Shopify standard product taxonomy and validate title/handle uniqueness before publishing.
- **HITL Gate:** Only sync products that hold a verified `APPROVED` `ReviewDecision` for the active `ReviewVersion`.
