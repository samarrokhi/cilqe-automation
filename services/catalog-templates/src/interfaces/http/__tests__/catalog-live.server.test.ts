import { issueMockInternalJwt } from '@cilqe/auth';
import type {
  CatalogFamilyPrintZonesResponseDto,
  CatalogFamilyVariantsResponseDto,
  CatalogVariantPricesResponseDto,
  ProviderId,
  ResolveSupplierProductResponseDto,
} from '@cilqe/generated-types';
import { describe, expect, it } from 'vitest';
import type { ProviderCatalogAdapter } from '../../../domain/ports/provider-catalog.adapter.js';
import { GelatoCatalogAdapter } from '../../../infrastructure/adapters/gelato/gelato-catalog.adapter.js';
import { buildServer } from '../server.js';

function setupCatalogServer() {
  const catalogAdapters = new Map<ProviderId, ProviderCatalogAdapter>([
    ['gelato', new GelatoCatalogAdapter({ mode: 'mock' })],
  ]);

  return buildServer({
    catalogAdapters,
    auth: { allowMockKey: true },
  });
}

describe('catalog-templates Live Discovery, Family Variants & Pricing HTTP API', () => {
  it('supports live catalog search, hydration, family variants, chunked prices, RBAC, and retired BlankTemplate removal', async () => {
    const app = setupCatalogServer();

    const viewer = await issueMockInternalJwt({ roles: ['viewer'], sub: 'viewer-1' });
    const operator = await issueMockInternalJwt({ roles: ['operator'], sub: 'op-1' });

    const healthRes = await app.inject({ method: 'GET', url: '/health' });
    expect(healthRes.statusCode).toBe(200);

    const catalogsRes = await app.inject({
      method: 'GET',
      url: '/v1/providers/gelato/catalogs',
      headers: { authorization: `Bearer ${viewer.token}` },
    });
    expect(catalogsRes.statusCode).toBe(200);

    const searchRes = await app.inject({
      method: 'POST',
      url: '/v1/providers/gelato/catalogs/t-shirts/search',
      headers: { authorization: `Bearer ${viewer.token}` },
      payload: {
        attributeFilters: { ApparelManufacturer: ['stanley-stella'] },
        limit: 10,
      },
    });
    expect(searchRes.statusCode).toBe(200);
    const searchJson = searchRes.json() as {
      families: Array<{
        familyKey: string;
        familyAttributes: Record<string, string>;
        sampleProductUids: string[];
      }>;
    };
    const sttuPreview = searchJson.families[0]!;

    // Viewer can inspect live family variants without DB writes
    const variantsRes = await app.inject({
      method: 'POST',
      url: '/v1/providers/gelato/catalogs/t-shirts/family-variants',
      headers: { authorization: `Bearer ${viewer.token}` },
      payload: {
        familyKey: sttuPreview.familyKey,
        familyAttributes: sttuPreview.familyAttributes,
      },
    });
    expect(variantsRes.statusCode).toBe(200);
    const variantsBody = variantsRes.json() as CatalogFamilyVariantsResponseDto;
    expect(variantsBody.totalVariants).toBe(3);
    expect(variantsBody.variants).toHaveLength(3);

    // Viewer cannot call live pricing endpoint
    const viewerPriceRes = await app.inject({
      method: 'POST',
      url: '/v1/providers/gelato/prices',
      headers: { authorization: `Bearer ${viewer.token}` },
      payload: {
        productUids: variantsBody.variants.map((v) => v.externalProductUid),
        country: 'DE',
        currency: 'EUR',
      },
    });
    expect(viewerPriceRes.statusCode).toBe(403);

    // Operator loads prices for up to 15 UIDs
    const opPriceRes = await app.inject({
      method: 'POST',
      url: '/v1/providers/gelato/prices',
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        productUids: [
          ...variantsBody.variants.map((v) => v.externalProductUid),
          'unknown_sku_uid',
        ],
        country: 'DE',
        currency: 'EUR',
      },
    });
    expect(opPriceRes.statusCode).toBe(200);
    const pricesBody = opPriceRes.json() as CatalogVariantPricesResponseDto;
    expect(pricesBody.quotes).toHaveLength(3);
    expect(pricesBody.missingProductUids).toEqual(['unknown_sku_uid']);

    // > 15 productUids is rejected with 400
    const tooManyRes = await app.inject({
      method: 'POST',
      url: '/v1/providers/gelato/prices',
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        productUids: Array.from({ length: 16 }, (_, i) => `sku-${i}`),
        country: 'DE',
        currency: 'EUR',
      },
    });
    expect(tooManyRes.statusCode).toBe(400);

    // Retired legacy BlankTemplate & raw-product endpoints return 404
    for (const url of ['/v1/blank-templates', '/v1/raw-product-families']) {
      const legacyRes = await app.inject({
        method: 'GET',
        url,
        headers: { authorization: `Bearer ${viewer.token}` },
      });
      expect(legacyRes.statusCode).toBe(404);
    }

    const legacyIngestRes = await app.inject({
      method: 'POST',
      url: '/v1/providers/gelato/ingest-templates',
      headers: { authorization: `Bearer ${operator.token}` },
      payload: { templateIds: ['gelato-tpl-mug-11oz'] },
    });
    expect(legacyIngestRes.statusCode).toBe(404);
  });

  it('returns all supplier print zones for a catalog family', async () => {
    const app = setupCatalogServer();
    const viewer = await issueMockInternalJwt({ roles: ['viewer'], sub: 'viewer-pz' });

    const res = await app.inject({
      method: 'POST',
      url: '/v1/providers/gelato/catalogs/t-shirts/print-zones',
      headers: { authorization: `Bearer ${viewer.token}` },
      payload: {
        familyKey: 'stanley-stella-sttu169',
        familyAttributes: {
          ApparelManufacturer: 'stanley-stella',
          ApparelModel: 'sttu169',
        },
      },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json() as CatalogFamilyPrintZonesResponseDto;
    expect(body.provider).toBe('gelato');
    expect(body.catalogUid).toBe('t-shirts');
    const placements = body.zones.map((zone) => zone.placement);
    expect(placements).toEqual(
      expect.arrayContaining(['default', 'back', 'sleeve_left', 'sleeve_right', 'neck_inner']),
    );
    for (const zone of body.zones) {
      expect(typeof zone.includedInSelectedFamily).toBe('boolean');
      expect(zone.label.length).toBeGreaterThan(0);
    }
  });

  it('resolves a supplier product UID into its sibling family and handles missing or invalid payloads', async () => {
    const app = setupCatalogServer();
    const viewer = await issueMockInternalJwt({ roles: ['viewer'], sub: 'viewer-resolve' });

    const okRes = await app.inject({
      method: 'POST',
      url: '/v1/providers/gelato/products/resolve',
      headers: { authorization: `Bearer ${viewer.token}` },
      payload: {
        productUid:
          'apparel_product_gca_t-shirt_gsc_longsleeve-crew_gcu_unisex_gqa_organic_gsi_xxs_gco_black_gpr_4-0_stanley-stella_sttu200',
      },
    });
    expect(okRes.statusCode).toBe(200);
    const resolved = okRes.json() as ResolveSupplierProductResponseDto;
    expect(resolved.catalogUid).toBe('t-shirts');
    expect(resolved.fallbackSingleVariant).toBe(false);
    expect(resolved.family.totalVariants).toBe(3);

    const notFoundRes = await app.inject({
      method: 'POST',
      url: '/v1/providers/gelato/products/resolve',
      headers: { authorization: `Bearer ${viewer.token}` },
      payload: { productUid: 'missing-uid' },
    });
    expect(notFoundRes.statusCode).toBe(404);

    const badRes = await app.inject({
      method: 'POST',
      url: '/v1/providers/gelato/products/resolve',
      headers: { authorization: `Bearer ${viewer.token}` },
      payload: { productUid: '' },
    });
    expect(badRes.statusCode).toBe(400);
  });
});
