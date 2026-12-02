import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundleWorkflowCode } from '@temporalio/worker';
import { describe, expect, it, vi } from 'vitest';
import type { NormalizedRawProductFamily } from '@cilqe/temporal-contracts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

describe('rawProductIngestionWorkflow & rawProductPriceEnrichmentWorkflow', () => {
  it('bundles raw product workflows cleanly for Temporal V8 isolate', async () => {
    const workflowsPath = path.resolve(__dirname, '../workflows/index.ts');
    const bundle = await bundleWorkflowCode({ workflowsPath });
    expect(bundle.code.length).toBeGreaterThan(0);
  });

  it('fetches 1 representative base price per family on ingest and chunks price enrichment', async () => {
    const mockFamily: NormalizedRawProductFamily = {
      provider: 'gelato',
      externalFamilyKey: 't-shirts::abc',
      catalogUid: 't-shirts',
      name: 'Stanley Stella STTU200',
      inferredCategory: 't-shirt',
      familyAttributes: { ApparelManufacturer: 'stanley-stella' },
      variantAxes: ['GarmentColor', 'GarmentSize'],
      mergeVariantsOnly: false,
      variants: [
        {
          externalProductUid: 'uid-1',
          status: 'ACTIVE',
          title: 'Black / XXS',
          options: { GarmentColor: 'black', GarmentSize: 'xxs' },
          colorHex: '#25282A',
          weightGrams: 232,
          dimensions: [],
          isPrintable: true,
          isStockable: false,
          supportedCountries: [],
          notSupportedCountries: [],
        },
        {
          externalProductUid: 'uid-2',
          status: 'ACTIVE',
          title: 'Black / M',
          options: { GarmentColor: 'black', GarmentSize: 'm' },
          colorHex: '#25282A',
          weightGrams: 255,
          dimensions: [],
          isPrintable: true,
          isStockable: false,
          supportedCountries: [],
          notSupportedCountries: [],
        },
      ],
    };

    const fetchAndGroupRawProducts = vi.fn(async () => ({
      families: [mockFamily],
      failedItems: [{ externalId: 'bad-uid', errorCode: 'PROVIDER_PRODUCT_NOT_FOUND', errorMessage: 'Missing' }],
    }));

    const fetchProductUnitPricesBestEffort = vi.fn(
      async ({
        externalProductUids,
        country,
        currency,
      }: {
        externalProductUids: readonly string[];
        country: string;
        currency: string;
      }) => {
        const out: Record<
          string,
          { externalProductUid: string; country: string; currency: string; unitCostCents: number }
        > = {};
        for (const uid of externalProductUids) {
          out[uid] = {
            externalProductUid: uid,
            country,
            currency,
            unitCostCents: 2494,
          };
        }
        return out;
      },
    );

    const upsertIngestedRawProductFamily = vi.fn(async () => ({
      externalFamilyKey: mockFamily.externalFamilyKey,
      familyTitle: mockFamily.name,
      outcome: 'CREATED' as const,
      familyId: 'fam-1',
      version: 1,
      variantCount: 2,
      errorCode: null,
      errorMessage: null,
    }));

    const recordRawProductRunState = vi.fn(async () => undefined);
    const loadRawProductFamilyForEnrichment = vi.fn(async () => ({
      familyId: 'fam-1',
      externalFamilyKey: mockFamily.externalFamilyKey,
      name: mockFamily.name,
      productUids: Array.from({ length: 18 }, (_, i) => `uid-${i + 1}`),
    }));
    const applyEnrichedRawProductPrices = vi.fn(async () => ({
      externalFamilyKey: mockFamily.externalFamilyKey,
      familyTitle: mockFamily.name,
      outcome: 'UPDATED' as const,
      familyId: 'fam-1',
      version: 2,
      variantCount: 18,
      errorCode: null,
      errorMessage: null,
    }));

    vi.resetModules();
    vi.doMock('@temporalio/workflow', () => ({
      defineQuery: (name: string) => name,
      setHandler: () => undefined,
      proxyActivities: () => ({
        fetchAndGroupRawProducts,
        fetchProductUnitPricesBestEffort,
        upsertIngestedRawProductFamily,
        recordRawProductRunState,
        loadRawProductFamilyForEnrichment,
        applyEnrichedRawProductPrices,
      }),
    }));

    const { rawProductIngestionWorkflow, rawProductPriceEnrichmentWorkflow } =
      await import('../workflows/raw-product-ingestion.workflow.js');

    const ingestResult = await rawProductIngestionWorkflow({
      runId: 'run-raw-1',
      provider: 'gelato',
      mode: 'product_uids',
      productUids: ['uid-1', 'bad-uid'],
      country: 'DE',
      currency: 'EUR',
      fetchBasePrice: true,
      requestedBy: 'op-1',
    });

    expect(ingestResult.status).toBe('PARTIAL_SUCCESS');
    expect(fetchProductUnitPricesBestEffort).toHaveBeenCalledTimes(1);
    expect(fetchProductUnitPricesBestEffort).toHaveBeenCalledWith({
      provider: 'gelato',
      externalProductUids: ['uid-1'],
      country: 'DE',
      currency: 'EUR',
    });

    fetchProductUnitPricesBestEffort.mockClear();

    const enrichResult = await rawProductPriceEnrichmentWorkflow({
      runId: 'run-enrich-1',
      provider: 'gelato',
      familyId: 'fam-1',
      country: 'US',
      currency: 'USD',
      requestedBy: 'op-1',
    });

    expect(enrichResult.status).toBe('COMPLETED');
    // 18 UIDs split into chunks of 15 and 3
    expect(fetchProductUnitPricesBestEffort).toHaveBeenCalledTimes(2);
    expect(applyEnrichedRawProductPrices).toHaveBeenCalledTimes(1);
  });
});
