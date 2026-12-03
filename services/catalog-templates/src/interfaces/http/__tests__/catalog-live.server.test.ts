import { issueMockInternalJwt } from '@cilqe/auth';
import type {
  CatalogFamilyVariantsResponseDto,
  CatalogVariantPricesResponseDto,
  ProviderId,
} from '@cilqe/generated-types';
import { describe, expect, it } from 'vitest';
import type { ProviderCatalogAdapter } from '../../../domain/ports/provider-catalog.adapter.js';
import type { ProviderTemplateAdapter } from '../../../domain/ports/provider-template.adapter.js';
import { GelatoCatalogAdapter } from '../../../infrastructure/adapters/gelato/gelato-catalog.adapter.js';
import { GelatoTemplateAdapter } from '../../../infrastructure/adapters/gelato/gelato-template.adapter.js';
import { MockAssetMirrorAdapter } from '../../../infrastructure/adapters/storage/mock-asset-mirror.adapter.js';
import {
  InMemoryBlankTemplateRepository,
  InMemoryIngestionRunRepository,
} from '../../../infrastructure/persistence/in-memory-blank-template.repository.js';
import { createCatalogTemplateIngestionActivities } from '../../temporal/catalog-ingestion.activities.js';
import { InProcessIngestionDispatcher } from '../../temporal/in-process-ingestion.dispatcher.js';
import { buildServer } from '../server.js';

function setupCatalogServer() {
  const repository = new InMemoryBlankTemplateRepository();
  const runRepository = new InMemoryIngestionRunRepository();
  const dispatcher = new InProcessIngestionDispatcher(
    createCatalogTemplateIngestionActivities({
      adapters: new Map<ProviderId, ProviderTemplateAdapter>([
        ['gelato', new GelatoTemplateAdapter({ mode: 'mock' })],
      ]),
      assetMirror: new MockAssetMirrorAdapter(),
      templateRepository: repository,
      runRepository,
    }),
  );

  const catalogAdapters = new Map<ProviderId, ProviderCatalogAdapter>([
    ['gelato', new GelatoCatalogAdapter({ mode: 'mock' })],
  ]);

  return buildServer({
    repository,
    runRepository,
    dispatcher,
    catalogAdapters,
    auth: { allowMockKey: true },
  });
}

describe('catalog-templates Live Discovery, Family Variants & Pricing HTTP API', () => {
  it('supports live catalog search, hydration, family variants, chunked prices, RBAC, and legacy raw-product removal', async () => {
    const app = setupCatalogServer();

    const viewer = await issueMockInternalJwt({ roles: ['viewer'], sub: 'viewer-1' });
    const operator = await issueMockInternalJwt({ roles: ['operator'], sub: 'op-1' });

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

    // Legacy raw-product persistence endpoints are removed
    const legacyRes = await app.inject({
      method: 'GET',
      url: '/v1/raw-product-families',
      headers: { authorization: `Bearer ${viewer.token}` },
    });
    expect(legacyRes.statusCode).toBe(404);
  });
});
