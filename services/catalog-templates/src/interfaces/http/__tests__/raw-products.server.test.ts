import { issueMockInternalJwt } from '@cilqe/auth';
import type {
  ProviderId,
  RawProductFamilyDto,
  RawProductIngestionRunDto,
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
import {
  InMemoryRawProductFamilyRepository,
  InMemoryRawProductIngestionRunRepository,
} from '../../../infrastructure/persistence/in-memory-raw-product-family.repository.js';
import {
  createCatalogRawProductActivities,
  createCatalogTemplateIngestionActivities,
} from '../../temporal/catalog-ingestion.activities.js';
import {
  InProcessIngestionDispatcher,
  InProcessRawProductIngestionDispatcher,
} from '../../temporal/in-process-ingestion.dispatcher.js';
import { buildServer } from '../server.js';

function setupRawServer() {
  const repository = new InMemoryBlankTemplateRepository();
  const runRepository = new InMemoryIngestionRunRepository();
  const templateDispatcher = new InProcessIngestionDispatcher(
    createCatalogTemplateIngestionActivities({
      adapters: new Map<ProviderId, ProviderTemplateAdapter>([
        ['gelato', new GelatoTemplateAdapter({ mode: 'mock' })],
      ]),
      assetMirror: new MockAssetMirrorAdapter(),
      templateRepository: repository,
      runRepository,
    }),
  );

  const rawProductFamilyRepository = new InMemoryRawProductFamilyRepository();
  const rawProductRunRepository = new InMemoryRawProductIngestionRunRepository();
  const catalogAdapters = new Map<ProviderId, ProviderCatalogAdapter>([
    ['gelato', new GelatoCatalogAdapter({ mode: 'mock' })],
  ]);
  const rawProductDispatcher = new InProcessRawProductIngestionDispatcher(
    createCatalogRawProductActivities({
      catalogAdapters,
      familyRepository: rawProductFamilyRepository,
      runRepository: rawProductRunRepository,
    }),
  );

  const app = buildServer({
    repository,
    runRepository,
    dispatcher: templateDispatcher,
    rawProductFamilyRepository,
    rawProductRunRepository,
    rawProductDispatcher,
    catalogAdapters,
    auth: { allowMockKey: true },
  });

  return { app, rawProductDispatcher };
}

describe('catalog-templates Raw Products HTTP API', () => {
  it('supports catalog browsing, search preview, grouped ingestion, idempotency, shortlisting, and on-demand price enrichment', async () => {
    const { app, rawProductDispatcher } = setupRawServer();

    const viewer = await issueMockInternalJwt({ roles: ['viewer'], sub: 'viewer-1' });
    const operator = await issueMockInternalJwt({
      roles: ['operator'],
      sub: 'op-1',
    });
    const admin = await issueMockInternalJwt({ roles: ['admin'], sub: 'admin-1' });
    const viewerToken = viewer.token;
    const operatorToken = operator.token;
    const adminToken = admin.token;

    // Catalog browse & search (viewer allowed)
    const catalogsRes = await app.inject({
      method: 'GET',
      url: '/v1/providers/gelato/catalogs',
      headers: { authorization: `Bearer ${viewerToken}` },
    });
    expect(catalogsRes.statusCode).toBe(200);
    expect(
      (catalogsRes.json() as { items: Array<{ catalogUid: string }> }).items.some(
        (c) => c.catalogUid === 't-shirts',
      ),
    ).toBe(true);

    const searchRes = await app.inject({
      method: 'POST',
      url: '/v1/providers/gelato/catalogs/t-shirts/search',
      headers: { authorization: `Bearer ${viewerToken}` },
      payload: {
        attributeFilters: { ApparelManufacturer: ['stanley-stella'] },
        limit: 10,
      },
    });
    expect(searchRes.statusCode).toBe(200);
    const searchJson = searchRes.json() as {
      items: unknown[];
      families: Array<{
        familyKey: string;
        familyTitle: string;
        variantCount: number;
        familyAttributes: Record<string, string>;
        sampleProductUids: string[];
        supplierUrl: string;
        printPlacementLabel: string | null;
      }>;
    };
    expect(searchJson.items).toHaveLength(3);
    expect(searchJson.families).toHaveLength(1);
    const sttuPreview = searchJson.families[0]!;
    expect(sttuPreview.variantCount).toBe(3);
    expect(sttuPreview.supplierUrl).toBe('https://www.gelato.com/c/t-shirts');

    const hydrateRes = await app.inject({
      method: 'POST',
      url: '/v1/providers/gelato/catalogs/t-shirts/hydrate-families',
      headers: { authorization: `Bearer ${viewerToken}` },
      payload: {
        country: 'DE',
        currency: 'EUR',
        families: [
          {
            familyKey: sttuPreview.familyKey,
            familyAttributes: sttuPreview.familyAttributes,
            sampleProductUid: sttuPreview.sampleProductUids[0]!,
          },
        ],
      },
    });
    expect(hydrateRes.statusCode).toBe(200);
    expect(hydrateRes.json()).toMatchObject({
      catalogUid: 't-shirts',
      country: 'DE',
      currency: 'EUR',
      summaries: [
        {
          familyKey: sttuPreview.familyKey,
          variantCount: 3,
          isExactSummary: true,
          basePrice: { country: 'DE', currency: 'EUR', unitCostCents: 2494 },
        },
      ],
    });

    const invalidHydrateRes = await app.inject({
      method: 'POST',
      url: '/v1/providers/gelato/catalogs/t-shirts/hydrate-families',
      headers: { authorization: `Bearer ${viewerToken}` },
      payload: { country: 'DE', currency: 'EUR', families: [] },
    });
    expect(invalidHydrateRes.statusCode).toBe(400);

    // Viewer cannot ingest
    const forbiddenIngest = await app.inject({
      method: 'POST',
      url: '/v1/providers/gelato/ingest-raw-products',
      headers: { authorization: `Bearer ${viewerToken}` },
      payload: {
        mode: 'catalog_filter',
        catalogUid: 't-shirts',
        country: 'DE',
        currency: 'EUR',
      },
    });
    expect(forbiddenIngest.statusCode).toBe(403);

    // Operator ingests Stanley/Stella t-shirts with idempotency key
    const ingestRes = await app.inject({
      method: 'POST',
      url: '/v1/providers/gelato/ingest-raw-products',
      headers: {
        authorization: `Bearer ${operatorToken}`,
        'idempotency-key': 'raw-idem-1',
      },
      payload: {
        mode: 'catalog_filter',
        catalogUid: 't-shirts',
        attributeFilters: { ApparelManufacturer: ['stanley-stella'] },
        country: 'DE',
        currency: 'EUR',
        fetchBasePrice: true,
      },
    });
    expect(ingestRes.statusCode).toBe(202);
    const runDto = ingestRes.json() as RawProductIngestionRunDto;

    // Replay same key -> 202 same runId
    const replayRes = await app.inject({
      method: 'POST',
      url: '/v1/providers/gelato/ingest-raw-products',
      headers: {
        authorization: `Bearer ${operatorToken}`,
        'idempotency-key': 'raw-idem-1',
      },
      payload: {
        mode: 'catalog_filter',
        catalogUid: 't-shirts',
        attributeFilters: { ApparelManufacturer: ['stanley-stella'] },
        country: 'DE',
        currency: 'EUR',
        fetchBasePrice: true,
      },
    });
    expect(replayRes.statusCode).toBe(202);
    expect((replayRes.json() as RawProductIngestionRunDto).runId).toBe(runDto.runId);

    // Conflict same key, different payload -> 409
    const conflictRes = await app.inject({
      method: 'POST',
      url: '/v1/providers/gelato/ingest-raw-products',
      headers: {
        authorization: `Bearer ${operatorToken}`,
        'idempotency-key': 'raw-idem-1',
      },
      payload: {
        mode: 'catalog_filter',
        catalogUid: 'mugs',
        country: 'US',
        currency: 'USD',
      },
    });
    expect(conflictRes.statusCode).toBe(409);

    await rawProductDispatcher.drain();

    const runStatusRes = await app.inject({
      method: 'GET',
      url: `/v1/raw-product-runs/${runDto.runId}`,
      headers: { authorization: `Bearer ${viewerToken}` },
    });
    expect(runStatusRes.statusCode).toBe(200);
    expect((runStatusRes.json() as RawProductIngestionRunDto).status).toBe('COMPLETED');

    const familiesRes = await app.inject({
      method: 'GET',
      url: '/v1/raw-product-families',
      headers: { authorization: `Bearer ${viewerToken}` },
    });
    expect(familiesRes.statusCode).toBe(200);
    const familiesBody = familiesRes.json() as {
      items: RawProductFamilyDto[];
      total: number;
      limit: number;
      offset: number;
      hasMore: boolean;
    };
    expect(familiesBody.total).toBe(1);
    expect(familiesBody.limit).toBe(50);
    expect(familiesBody.offset).toBe(0);
    expect(familiesBody.hasMore).toBe(false);
    const families = familiesBody.items;
    expect(families).toHaveLength(1);
    const sttu = families[0]!;
    expect(sttu.variants).toHaveLength(3);
    expect(sttu.basePriceSummaries[0]?.pricedVariantCount).toBe(1);
    expect(sttu.basePriceSummaries[0]?.minUnitCostCents).toBe(2494);

    // Operator shortlists family and toggles variant selection, cannot archive
    const targetVariantUid = sttu.variants[0]!.externalProductUid;
    const shortlistRes = await app.inject({
      method: 'PATCH',
      url: `/v1/raw-product-families/${sttu.id}`,
      headers: { authorization: `Bearer ${operatorToken}` },
      payload: {
        status: 'SHORTLISTED',
        variantSelections: [
          { externalProductUid: targetVariantUid, isSelectedForOffers: false },
        ],
      },
    });
    expect(shortlistRes.statusCode).toBe(200);
    const shortlistedBody = shortlistRes.json() as RawProductFamilyDto;
    expect(shortlistedBody.status).toBe('SHORTLISTED');
    expect(
      shortlistedBody.variants.find((v) => v.externalProductUid === targetVariantUid)
        ?.isSelectedForOffers,
    ).toBe(false);

    const forbiddenArchive = await app.inject({
      method: 'PATCH',
      url: `/v1/raw-product-families/${sttu.id}`,
      headers: { authorization: `Bearer ${operatorToken}` },
      payload: { status: 'ARCHIVED' },
    });
    expect(forbiddenArchive.statusCode).toBe(403);

    // On-demand price enrichment for US/USD across all 3 variants
    const enrichRes = await app.inject({
      method: 'POST',
      url: `/v1/raw-product-families/${sttu.id}/enrich-prices`,
      headers: { authorization: `Bearer ${operatorToken}` },
      payload: { country: 'US', currency: 'USD' },
    });
    expect(enrichRes.statusCode).toBe(202);
    await rawProductDispatcher.drain();

    const detailRes = await app.inject({
      method: 'GET',
      url: `/v1/raw-product-families/${sttu.id}`,
      headers: { authorization: `Bearer ${viewerToken}` },
    });
    expect(detailRes.statusCode).toBe(200);
    const updatedFamily = detailRes.json() as RawProductFamilyDto;
    const usSummary = updatedFamily.basePriceSummaries.find(
      (s) => s.country === 'US' && s.currency === 'USD',
    );
    expect(usSummary).toEqual({
      country: 'US',
      currency: 'USD',
      minUnitCostCents: 2540,
      maxUnitCostCents: 2650,
      pricedVariantCount: 3,
      totalVariantCount: 3,
    });

    // Admin can archive
    const archiveRes = await app.inject({
      method: 'PATCH',
      url: `/v1/raw-product-families/${sttu.id}`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { status: 'ARCHIVED' },
    });
    expect(archiveRes.statusCode).toBe(200);

    // Pagination validation and offset behavior
    const pagedRes = await app.inject({
      method: 'GET',
      url: '/v1/raw-product-families?limit=1&offset=1',
      headers: { authorization: `Bearer ${viewerToken}` },
    });
    expect(pagedRes.statusCode).toBe(200);
    expect(pagedRes.json()).toMatchObject({
      items: [],
      total: 1,
      limit: 1,
      offset: 1,
      hasMore: false,
    });

    const invalidLimitRes = await app.inject({
      method: 'GET',
      url: '/v1/raw-product-families?limit=0',
      headers: { authorization: `Bearer ${viewerToken}` },
    });
    expect(invalidLimitRes.statusCode).toBe(400);
  });
});
