import { defineQuery, proxyActivities, setHandler } from '@temporalio/workflow';
import {
  QUERIES,
  TASK_QUEUES,
  type CatalogRawProductActivities,
  type NormalizedMarketPrice,
  type RawProductIngestionItemStatus,
  type RawProductIngestionStatus,
  type RawProductIngestionWorkflowInput,
  type RawProductPriceEnrichmentWorkflowInput,
} from '@cilqe/temporal-contracts';

const rawProductActivities = proxyActivities<CatalogRawProductActivities>({
  taskQueue: TASK_QUEUES.CATALOG_ACTIVITIES,
  startToCloseTimeout: '3 minutes',
  retry: {
    initialInterval: '2s',
    backoffCoefficient: 2,
    maximumAttempts: 5,
  },
});

export const getRawProductRunStatusQuery = defineQuery<RawProductIngestionStatus>(
  QUERIES.GET_RAW_PRODUCT_RUN_STATUS,
);

function extractErrorDetails(err: unknown): { code: string; message: string } {
  if (err && typeof err === 'object') {
    const e = err as {
      type?: unknown;
      code?: unknown;
      message?: unknown;
      cause?: { type?: unknown; code?: unknown; message?: unknown };
    };
    const code =
      typeof e.cause?.type === 'string'
        ? e.cause.type
        : typeof e.type === 'string'
          ? e.type
          : typeof e.code === 'string'
            ? e.code
            : 'RAW_PRODUCT_ERROR';
    const message =
      typeof e.cause?.message === 'string'
        ? e.cause.message
        : typeof e.message === 'string'
          ? e.message
          : 'Raw product workflow failed.';
    return { code, message };
  }
  return { code: 'RAW_PRODUCT_ERROR', message: String(err) };
}

export async function rawProductIngestionWorkflow(
  input: RawProductIngestionWorkflowInput,
): Promise<RawProductIngestionStatus> {
  let state: RawProductIngestionStatus = {
    runId: input.runId,
    provider: input.provider,
    mode: input.mode,
    status: 'RUNNING',
    items: [],
  };

  setHandler(getRawProductRunStatusQuery, () => state);

  await rawProductActivities.recordRawProductRunState({
    runId: input.runId,
    status: 'RUNNING',
    items: [],
  });

  const items: RawProductIngestionItemStatus[] = [];

  try {
    const grouped = await rawProductActivities.fetchAndGroupRawProducts({
      provider: input.provider,
      mode: input.mode,
      ...(input.catalogUid !== undefined ? { catalogUid: input.catalogUid } : {}),
      ...(input.attributeFilters !== undefined
        ? { attributeFilters: input.attributeFilters }
        : {}),
      ...(input.limit !== undefined ? { limit: input.limit } : {}),
      ...(input.offset !== undefined ? { offset: input.offset } : {}),
      ...(input.productUids !== undefined ? { productUids: input.productUids } : {}),
    });

    for (const failed of grouped.failedItems) {
      items.push({
        externalFamilyKey: failed.externalId,
        familyTitle: null,
        outcome: 'FAILED',
        familyId: null,
        version: null,
        variantCount: 0,
        errorCode: failed.errorCode,
        errorMessage: failed.errorMessage,
      });
    }

    let pricesByProductUid: Record<string, NormalizedMarketPrice> = {};
    if (input.fetchBasePrice && grouped.families.length > 0) {
      const representativeUids = grouped.families
        .map(
          (f) =>
            (f.variants.find((v) => v.status === 'ACTIVE') ?? f.variants[0])
              ?.externalProductUid,
        )
        .filter((u): u is string => Boolean(u));

      if (representativeUids.length > 0) {
        pricesByProductUid =
          await rawProductActivities.fetchProductUnitPricesBestEffort({
            provider: input.provider,
            externalProductUids: representativeUids,
            country: input.country,
            currency: input.currency,
          });
      }
    }

    for (const family of grouped.families) {
      try {
        const result = await rawProductActivities.upsertIngestedRawProductFamily({
          runId: input.runId,
          family,
          pricesByProductUid,
          requestedBy: input.requestedBy,
        });
        items.push(result);
      } catch (err) {
        const details = extractErrorDetails(err);
        items.push({
          externalFamilyKey: family.externalFamilyKey,
          familyTitle: family.name,
          outcome: 'FAILED',
          familyId: null,
          version: null,
          variantCount: family.variants.length,
          errorCode: details.code,
          errorMessage: details.message,
        });
      }
    }
  } catch (err) {
    const details = extractErrorDetails(err);
    items.push({
      externalFamilyKey: input.catalogUid ?? 'raw-products',
      familyTitle: null,
      outcome: 'FAILED',
      familyId: null,
      version: null,
      variantCount: 0,
      errorCode: details.code,
      errorMessage: details.message,
    });
  }

  const succeeded = items.filter((i) => i.outcome !== 'FAILED').length;
  const failed = items.filter((i) => i.outcome === 'FAILED').length;
  const finalStatus: RawProductIngestionStatus['status'] =
    succeeded === 0 && failed > 0
      ? 'FAILED'
      : succeeded > 0 && failed > 0
        ? 'PARTIAL_SUCCESS'
        : 'COMPLETED';

  state = {
    runId: input.runId,
    provider: input.provider,
    mode: input.mode,
    status: finalStatus,
    items,
  };

  await rawProductActivities.recordRawProductRunState({
    runId: input.runId,
    status: finalStatus,
    items,
  });

  return state;
}

const PRICE_CHUNK_SIZE = 15;

export async function rawProductPriceEnrichmentWorkflow(
  input: RawProductPriceEnrichmentWorkflowInput,
): Promise<RawProductIngestionStatus> {
  let state: RawProductIngestionStatus = {
    runId: input.runId,
    provider: input.provider,
    mode: 'enrich_prices',
    status: 'RUNNING',
    items: [],
  };

  setHandler(getRawProductRunStatusQuery, () => state);

  await rawProductActivities.recordRawProductRunState({
    runId: input.runId,
    status: 'RUNNING',
    items: [],
  });

  const items: RawProductIngestionItemStatus[] = [];

  try {
    const loaded = await rawProductActivities.loadRawProductFamilyForEnrichment({
      familyId: input.familyId,
    });

    const targetUids =
      input.variantProductUids && input.variantProductUids.length > 0
        ? loaded.productUids.filter((u) => input.variantProductUids?.includes(u))
        : loaded.productUids;

    const mergedPrices: Record<string, NormalizedMarketPrice> = {};
    for (let i = 0; i < targetUids.length; i += PRICE_CHUNK_SIZE) {
      const chunk = targetUids.slice(i, i + PRICE_CHUNK_SIZE);
      const chunkPrices = await rawProductActivities.fetchProductUnitPricesBestEffort({
        provider: input.provider,
        externalProductUids: chunk,
        country: input.country,
        currency: input.currency,
      });
      Object.assign(mergedPrices, chunkPrices);
    }

    const updated = await rawProductActivities.applyEnrichedRawProductPrices({
      runId: input.runId,
      familyId: input.familyId,
      pricesByProductUid: mergedPrices,
      requestedBy: input.requestedBy,
    });
    items.push(updated);
  } catch (err) {
    const details = extractErrorDetails(err);
    items.push({
      externalFamilyKey: input.familyId,
      familyTitle: null,
      outcome: 'FAILED',
      familyId: input.familyId,
      version: null,
      variantCount: 0,
      errorCode: details.code,
      errorMessage: details.message,
    });
  }

  const finalStatus: RawProductIngestionStatus['status'] =
    items.every((i) => i.outcome === 'FAILED') ? 'FAILED' : 'COMPLETED';

  state = {
    runId: input.runId,
    provider: input.provider,
    mode: 'enrich_prices',
    status: finalStatus,
    items,
  };

  await rawProductActivities.recordRawProductRunState({
    runId: input.runId,
    status: finalStatus,
    items,
  });

  return state;
}
