import { createHash } from 'node:crypto';
import type { DomainResult } from '../../../domain/entities/publish-policy.js';
import type {
  ShopifyPublishCommand,
  ShopifyPublishResult,
  ShopifyPublisherPort,
} from '../../../domain/ports/commerce.ports.js';

export interface ShopifyAdapterConfig {
  readonly storeDomain?: string | undefined;
  readonly adminToken?: string | undefined;
  readonly apiVersion?: string | undefined;
  readonly fetchImpl?: typeof fetch | undefined;
  readonly maxRetries?: number | undefined;
  readonly retryBaseDelayMs?: number | undefined;
}

interface GraphQlResponse<T> {
  data?: T;
  errors?: Array<{ message: string; extensions?: { code?: string } }>;
}

interface StagedUploadTarget {
  url: string;
  resourceUrl: string;
  parameters: Array<{ name: string; value: string }>;
}

const STAGED_UPLOADS_CREATE_MUTATION = `
  mutation StagedUploadsCreate($input: [StagedUploadInput!]!) {
    stagedUploadsCreate(input: $input) {
      stagedTargets {
        url
        resourceUrl
        parameters { name value }
      }
      userErrors { field message }
    }
  }
`;

const PRODUCT_SET_MUTATION = `
  mutation ProductSet($synchronous: Boolean!, $input: ProductSetInput!) {
    productSet(synchronous: $synchronous, input: $input) {
      product {
        id
        handle
        status
        variants(first: 100) {
          nodes { id sku }
        }
      }
      userErrors { field message code }
    }
  }
`;

function parseDataUrl(dataUrl: string): { mimeType: string; bytes: Buffer; ext: string } | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match || !match[1] || !match[2]) return null;
  const mimeType = match[1];
  const ext = mimeType.includes('png') ? 'png' : mimeType.includes('jpeg') ? 'jpg' : 'webp';
  return { mimeType, bytes: Buffer.from(match[2], 'base64'), ext };
}

function sha256Short(input: string, len = 12): string {
  return createHash('sha256').update(input, 'utf8').digest('hex').slice(0, len);
}

function centsToDecimal(cents: number): string {
  return (cents / 100).toFixed(2);
}

function extractNumericId(gid: string): string {
  const parts = gid.split('/');
  return parts[parts.length - 1] ?? gid;
}

export class ShopifyAdminGraphqlAdapter implements ShopifyPublisherPort {
  private readonly storeDomain: string;
  private readonly adminToken: string;
  private readonly apiVersion: string;
  private readonly fetchImpl: typeof fetch;
  private readonly maxRetries: number;
  private readonly retryBaseDelayMs: number;

  constructor(config: ShopifyAdapterConfig = {}) {
    this.storeDomain = (config.storeDomain ?? process.env.SHOPIFY_STORE_DOMAIN ?? '')
      .trim()
      .replace(/^https?:\/\//, '')
      .replace(/\/+$/, '');
    this.adminToken = (config.adminToken ?? process.env.SHOPIFY_ADMIN_TOKEN ?? '').trim();
    this.apiVersion = (config.apiVersion ?? process.env.SHOPIFY_API_VERSION ?? '2025-10').trim();
    this.fetchImpl = config.fetchImpl ?? fetch;
    this.maxRetries = config.maxRetries ?? 3;
    this.retryBaseDelayMs = config.retryBaseDelayMs ?? 100;
  }

  async publishProduct(cmd: ShopifyPublishCommand): Promise<DomainResult<ShopifyPublishResult>> {
    // INV-SAFE-01: zero outbound network calls in mock mode
    if (cmd.providerMode === 'mock') {
      const storeDomain = this.storeDomain || 'mock-store.myshopify.com';
      const productHash = sha256Short(cmd.idempotencyKey, 12);
      const shopifyProductId = `gid://shopify/Product/mock-${productHash}`;
      const shopifyAdminUrl = `https://${storeDomain}/admin/products/mock-${productHash}`;
      return {
        ok: true,
        value: {
          shopifyStoreDomain: storeDomain,
          shopifyProductId,
          shopifyAdminUrl,
          handle: cmd.draft.listingCopy.handle,
          status: 'DRAFT',
          uploadedMediaCount: Object.keys(cmd.mockupDataUrls ?? {}).length,
          variants: cmd.variants.map((v) => ({
            externalProductUid: v.externalProductUid,
            sku: v.sku,
            shopifyVariantId: `gid://shopify/ProductVariant/mock-${sha256Short(v.sku, 12)}`,
          })),
        },
      };
    }

    if (!this.storeDomain || !this.adminToken) {
      return {
        ok: false,
        error: {
          code: 'SHOPIFY_CONFIG_MISSING',
          message:
            'SHOPIFY_STORE_DOMAIN and SHOPIFY_ADMIN_TOKEN are required in sandbox or live mode.',
        },
      };
    }

    const uploadedMediaByHash = new Map<string, string>();
    const mediaResourceByColorKey = new Map<string, string>();
    const rawMockups = Object.entries(cmd.mockupDataUrls ?? {});

    for (const [colorKey, dataUrl] of rawMockups) {
      const parsed = parseDataUrl(dataUrl);
      if (!parsed) continue;
      const contentHash = createHash('sha256').update(parsed.bytes).digest('hex');
      const existingResource = uploadedMediaByHash.get(contentHash);
      if (existingResource) {
        mediaResourceByColorKey.set(colorKey.toLowerCase(), existingResource);
        continue;
      }

      const stageResult = await this.graphql<{
        stagedUploadsCreate: {
          stagedTargets: StagedUploadTarget[];
          userErrors: Array<{ field?: string[]; message: string }>;
        };
      }>(STAGED_UPLOADS_CREATE_MUTATION, {
        input: [
          {
            filename: `${cmd.draft.listingCopy.handle}-${contentHash.slice(0, 8)}.${parsed.ext}`,
            mimeType: parsed.mimeType,
            httpMethod: 'PUT',
            resource: 'PRODUCT_IMAGE',
            fileSize: String(parsed.bytes.byteLength),
          },
        ],
      });

      if (!stageResult.ok) return stageResult;
      const payload = stageResult.value.stagedUploadsCreate;
      if (payload.userErrors.length > 0 || !payload.stagedTargets[0]) {
        return {
          ok: false,
          error: {
            code: 'SHOPIFY_STAGED_UPLOAD_ERROR',
            message:
              payload.userErrors.map((e) => e.message).join('; ') ||
              'stagedUploadsCreate returned no target.',
          },
        };
      }

      const target = payload.stagedTargets[0];
      const headers: Record<string, string> = { 'Content-Type': parsed.mimeType };
      for (const param of target.parameters) {
        if (param.name.toLowerCase() !== 'key') {
          headers[param.name] = param.value;
        }
      }
      const uploadResp = await this.fetchImpl(target.url, {
        method: 'PUT',
        headers,
        body: new Uint8Array(parsed.bytes),
      });
      if (!uploadResp.ok) {
        return {
          ok: false,
          error: {
            code: 'SHOPIFY_MEDIA_UPLOAD_FAILED',
            message: `Staged media PUT failed with HTTP ${uploadResp.status}.`,
          },
        };
      }

      uploadedMediaByHash.set(contentHash, target.resourceUrl);
      mediaResourceByColorKey.set(colorKey.toLowerCase(), target.resourceUrl);
    }

    const distinctColors = [...new Set(cmd.variants.map((v) => v.colorName))];
    const distinctSizes = [...new Set(cmd.variants.map((v) => v.sizeName))];

    const files = [...uploadedMediaByHash.values()].map((originalSource) => ({
      contentType: 'IMAGE',
      originalSource,
      alt: cmd.draft.title,
    }));

    const productMetafields: Array<{
      namespace: string;
      key: string;
      type: string;
      value: string;
    }> = [
      {
        namespace: 'cilqe',
        key: 'offer_id',
        type: 'single_line_text_field',
        value: cmd.draft.offerId,
      },
      {
        namespace: 'cilqe',
        key: 'draft_content_hash',
        type: 'single_line_text_field',
        value: cmd.draft.contentHash,
      },
    ];

    if (cmd.draft.listingCopy.sizeGuide) {
      productMetafields.push({
        namespace: 'cilqe',
        key: 'size_guide',
        type: 'json',
        value: JSON.stringify(cmd.draft.listingCopy.sizeGuide),
      });
    }

    const variantInputs = cmd.variants.map((v) => {
      const colorResource =
        mediaResourceByColorKey.get(v.colorName.toLowerCase()) ??
        (v.colorHex ? mediaResourceByColorKey.get(v.colorHex.toLowerCase()) : undefined);
      return {
        sku: v.sku,
        price: centsToDecimal(v.retailPriceCents),
        optionValues: [
          { optionName: 'Color', name: v.colorName },
          { optionName: 'Size', name: v.sizeName },
        ],
        ...(colorResource
          ? { file: { contentType: 'IMAGE', originalSource: colorResource, alt: v.title } }
          : {}),
        metafields: [
          {
            namespace: 'cilqe',
            key: 'gelato_product_uid',
            type: 'single_line_text_field',
            value: v.externalProductUid,
          },
          {
            namespace: 'cilqe',
            key: 'artwork_content_hash',
            type: 'single_line_text_field',
            value: v.artworkContentHash,
          },
          {
            namespace: 'cilqe',
            key: 'placements_json',
            type: 'json',
            value: v.placementsJson,
          },
        ],
      };
    });

    const productSetResult = await this.graphql<{
      productSet: {
        product: {
          id: string;
          handle: string;
          status: string;
          variants: { nodes: Array<{ id: string; sku: string }> };
        } | null;
        userErrors: Array<{ field?: string[]; message: string; code?: string }>;
      };
    }>(PRODUCT_SET_MUTATION, {
      synchronous: true,
      input: {
        title: cmd.draft.title,
        handle: cmd.draft.listingCopy.handle,
        descriptionHtml: cmd.draft.listingCopy.descriptionHtml,
        productType: cmd.draft.listingCopy.productType ?? undefined,
        vendor: cmd.draft.listingCopy.vendor ?? cmd.draft.brand ?? 'Cilqe',
        tags: cmd.draft.listingCopy.tags,
        status: cmd.targetStatus,
        seo: {
          title: cmd.draft.listingCopy.seoTitle,
          description: cmd.draft.listingCopy.metaDescription,
        },
        productOptions: [
          { name: 'Color', values: distinctColors.map((name) => ({ name })) },
          { name: 'Size', values: distinctSizes.map((name) => ({ name })) },
        ],
        files: files.length > 0 ? files : undefined,
        metafields: productMetafields,
        variants: variantInputs,
      },
    });

    if (!productSetResult.ok) return productSetResult;
    const payload = productSetResult.value.productSet;
    if (payload.userErrors.length > 0 || !payload.product) {
      return {
        ok: false,
        error: {
          code: 'SHOPIFY_PRODUCT_SET_ERROR',
          message:
            payload.userErrors.map((e) => e.message).join('; ') ||
            'productSet returned no product.',
        },
      };
    }

    const shopifyVariantBySku = new Map(payload.product.variants.nodes.map((n) => [n.sku, n.id]));
    const numericId = extractNumericId(payload.product.id);

    return {
      ok: true,
      value: {
        shopifyStoreDomain: this.storeDomain,
        shopifyProductId: payload.product.id,
        shopifyAdminUrl: `https://${this.storeDomain}/admin/products/${numericId}`,
        handle: payload.product.handle,
        status: payload.product.status === 'ACTIVE' ? 'ACTIVE' : 'DRAFT',
        uploadedMediaCount: uploadedMediaByHash.size,
        variants: cmd.variants.map((v) => ({
          externalProductUid: v.externalProductUid,
          sku: v.sku,
          shopifyVariantId:
            shopifyVariantBySku.get(v.sku) ??
            `gid://shopify/ProductVariant/unknown-${sha256Short(v.sku, 8)}`,
        })),
      },
    };
  }

  private async graphql<T>(
    query: string,
    variables: Record<string, unknown>,
  ): Promise<DomainResult<T>> {
    const endpoint = `https://${this.storeDomain}/admin/api/${this.apiVersion}/graphql.json`;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      const resp = await this.fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Shopify-Access-Token': this.adminToken,
        },
        body: JSON.stringify({ query, variables }),
      });

      if (resp.status >= 500 || resp.status === 429) {
        if (attempt < this.maxRetries) {
          await new Promise((r) => setTimeout(r, this.retryBaseDelayMs * 2 ** attempt));
          continue;
        }
        return {
          ok: false,
          error: {
            code: 'SHOPIFY_HTTP_ERROR',
            message: `Shopify GraphQL request failed with HTTP ${resp.status}.`,
          },
        };
      }

      if (!resp.ok) {
        return {
          ok: false,
          error: {
            code: 'SHOPIFY_HTTP_ERROR',
            message: `Shopify GraphQL request failed with HTTP ${resp.status}.`,
          },
        };
      }

      const json = (await resp.json()) as GraphQlResponse<T>;
      const isThrottled = json.errors?.some((e) => e.extensions?.code === 'THROTTLED');
      if (isThrottled && attempt < this.maxRetries) {
        await new Promise((r) => setTimeout(r, this.retryBaseDelayMs * 2 ** attempt));
        continue;
      }

      if (json.errors && json.errors.length > 0) {
        return {
          ok: false,
          error: {
            code: isThrottled ? 'SHOPIFY_THROTTLED' : 'SHOPIFY_GRAPHQL_ERROR',
            message: json.errors.map((e) => e.message).join('; '),
          },
        };
      }

      if (!json.data) {
        return {
          ok: false,
          error: {
            code: 'SHOPIFY_EMPTY_RESPONSE',
            message: 'Shopify GraphQL returned no data.',
          },
        };
      }

      return { ok: true, value: json.data };
    }

    return {
      ok: false,
      error: {
        code: 'SHOPIFY_RETRY_EXHAUSTED',
        message: 'Shopify GraphQL retry attempts exhausted.',
      },
    };
  }
}
