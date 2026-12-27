import { describe, expect, it, vi } from 'vitest';
import { ShopifyAdminGraphqlAdapter } from '../infrastructure/adapters/shopify/shopify-admin-graphql.adapter.js';
import { makeApprovedDraftFixture } from './commerce.domain.test.js';

const TINY_WEBP_DATA_URL =
  'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';

describe('ShopifyAdminGraphqlAdapter', () => {
  it('makes zero outbound network calls in mock mode and returns synthetic receipt data', async () => {
    const fetchMock = vi.fn();
    const adapter = new ShopifyAdminGraphqlAdapter({ fetchImpl: fetchMock as unknown as typeof fetch });
    const { draft } = makeApprovedDraftFixture();

    const res = await adapter.publishProduct({
      draft,
      targetStatus: 'DRAFT',
      providerMode: 'mock',
      dryRun: true,
      idempotencyKey: 'cilqe:shopify:publish-offer:off_001:v2',
      variants: [
        {
          externalProductUid: 'gelato_tee_black_m',
          sku: 'CLQ-TEE-BLACK-M-ABC123',
          title: 'Black / M',
          retailPriceCents: 3200,
          colorName: 'Black',
          sizeName: 'M',
          colorHex: '#111111',
          placementsJson: '[]',
          artworkContentHash: 'b'.repeat(64),
        },
      ],
      mockupDataUrls: { Black: TINY_WEBP_DATA_URL },
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.shopifyProductId).toMatch(/^gid:\/\/shopify\/Product\/mock-/);
      expect(res.value.status).toBe('DRAFT');
      expect(res.value.uploadedMediaCount).toBe(1);
    }
  });

  it('deduplicates stagedUploadsCreate by contentHash, retries THROTTLED, and executes productSet with metafields', async () => {
    const calls: Array<{ url: string; method: string; body?: unknown }> = [];
    let productSetAttempts = 0;

    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const urlStr = String(url);
      const method = init?.method ?? 'GET';
      const parsedBody =
        typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
      calls.push({ url: urlStr, method, body: parsedBody });

      if (urlStr.includes('staged-upload.example')) {
        return new Response(null, { status: 200 });
      }

      const query = String((parsedBody as { query?: string })?.query ?? '');
      if (query.includes('stagedUploadsCreate')) {
        return new Response(
          JSON.stringify({
            data: {
              stagedUploadsCreate: {
                stagedTargets: [
                  {
                    url: 'https://staged-upload.example/put',
                    resourceUrl: 'https://cdn.shopify.example/staged/tee.webp',
                    parameters: [{ name: 'x-goog-meta-test', value: '1' }],
                  },
                ],
                userErrors: [],
              },
            },
          }),
          { status: 200 },
        );
      }

      if (query.includes('productSet')) {
        productSetAttempts++;
        if (productSetAttempts === 1) {
          return new Response(
            JSON.stringify({
              errors: [{ message: 'Throttled', extensions: { code: 'THROTTLED' } }],
            }),
            { status: 200 },
          );
        }
        return new Response(
          JSON.stringify({
            data: {
              productSet: {
                product: {
                  id: 'gid://shopify/Product/99887766',
                  handle: 'heavyweight-organic-graphic-tee',
                  status: 'DRAFT',
                  variants: {
                    nodes: [
                      {
                        id: 'gid://shopify/ProductVariant/11223344',
                        sku: 'CLQ-TEE-BLACK-M-ABC123',
                      },
                    ],
                  },
                },
                userErrors: [],
              },
            },
          }),
          { status: 200 },
        );
      }

      return new Response('unexpected', { status: 500 });
    });

    const adapter = new ShopifyAdminGraphqlAdapter({
      storeDomain: 'cilqe-dev.myshopify.com',
      adminToken: 'shpat_sanitized_fixture',
      retryBaseDelayMs: 1,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    const { draft } = makeApprovedDraftFixture();
    const res = await adapter.publishProduct({
      draft,
      targetStatus: 'DRAFT',
      providerMode: 'sandbox',
      dryRun: true,
      idempotencyKey: 'cilqe:shopify:publish-offer:off_001:v2',
      variants: [
        {
          externalProductUid: 'gelato_tee_black_m',
          sku: 'CLQ-TEE-BLACK-M-ABC123',
          title: 'Black / M',
          retailPriceCents: 3200,
          colorName: 'Black',
          sizeName: 'M',
          colorHex: '#111111',
          placementsJson: JSON.stringify(draft.creativeBinding.placements),
          artworkContentHash: 'b'.repeat(64),
        },
      ],
      // Duplicate bytes under two keys should trigger only 1 staged upload
      mockupDataUrls: {
        Black: TINY_WEBP_DATA_URL,
        '#111111': TINY_WEBP_DATA_URL,
      },
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.shopifyProductId).toBe('gid://shopify/Product/99887766');
      expect(res.value.shopifyAdminUrl).toBe(
        'https://cilqe-dev.myshopify.com/admin/products/99887766',
      );
      expect(res.value.uploadedMediaCount).toBe(1);
      expect(res.value.variants[0]?.shopifyVariantId).toBe(
        'gid://shopify/ProductVariant/11223344',
      );
    }

    const stageCalls = calls.filter((c) =>
      String((c.body as { query?: string } | undefined)?.query ?? '').includes(
        'stagedUploadsCreate',
      ),
    );
    expect(stageCalls).toHaveLength(1);
    expect(productSetAttempts).toBe(2);

    const lastProductSet = calls[calls.length - 1]?.body as {
      variables: {
        input: {
          status: string;
          metafields: Array<{ namespace: string; key: string }>;
          variants: Array<{
            file?: { originalSource: string };
            metafields: Array<{ namespace: string; key: string; value: string }>;
          }>;
        };
      };
    };
    expect(lastProductSet.variables.input.status).toBe('DRAFT');
    expect(
      lastProductSet.variables.input.metafields.some((m) => m.key === 'size_guide'),
    ).toBe(true);
    expect(lastProductSet.variables.input.variants[0]?.file?.originalSource).toBe(
      'https://cdn.shopify.example/staged/tee.webp',
    );
    expect(
      lastProductSet.variables.input.variants[0]?.metafields.some(
        (m) => m.key === 'gelato_product_uid' && m.value === 'gelato_tee_black_m',
      ),
    ).toBe(true);
  });
});
