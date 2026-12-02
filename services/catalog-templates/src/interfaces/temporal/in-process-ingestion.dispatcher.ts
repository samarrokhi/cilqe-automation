import type {
  IngestionItemResultDto,
  IngestionRunStatus,
  ProviderId,
  RawProductIngestionItemResultDto,
} from '@cilqe/generated-types';
import { createLogger } from '@cilqe/observability';
import type {
  CatalogRawProductActivities,
  CatalogTemplateIngestionActivities,
  NormalizedMarketPrice,
  NormalizedProviderTemplate,
} from '@cilqe/temporal-contracts';
import type {
  RawProductIngestionDispatchInput,
  RawProductIngestionDispatcherPort,
  RawProductPriceEnrichmentDispatchInput,
} from '../../domain/ports/raw-product-family.repository.js';
import type {
  DispatchTemplateIngestionInput,
  TemplateIngestionDispatcherPort,
} from '../../domain/ports/template-ingestion.dispatcher.js';

const logger = createLogger('catalog-templates');

export class InProcessIngestionDispatcher implements TemplateIngestionDispatcherPort {
  private readonly inFlight = new Set<Promise<void>>();

  public constructor(private readonly activities: CatalogTemplateIngestionActivities) {}

  public async dispatch(input: DispatchTemplateIngestionInput): Promise<void> {
    const task = this.executeRun(input).catch((err) => {
      logger.error({ runId: input.runId, err }, 'In-process ingestion run failed unexpectedly');
    });
    this.inFlight.add(task);
    void task.finally(() => {
      this.inFlight.delete(task);
    });
  }

  public async drain(): Promise<void> {
    while (this.inFlight.size > 0) {
      await Promise.all([...this.inFlight]);
    }
  }

  private async executeRun(input: DispatchTemplateIngestionInput): Promise<void> {
    await this.activities.recordIngestionRunState({
      runId: input.runId,
      status: 'RUNNING',
      items: [],
    });

    const fetchedTemplates: NormalizedProviderTemplate[] = [];
    const results: IngestionItemResultDto[] = [];

    for (const externalTemplateId of input.templateIds) {
      try {
        const tpl = await this.activities.fetchAndNormalizeProviderTemplate({
          provider: input.provider as ProviderId,
          externalTemplateId,
        });
        fetchedTemplates.push(tpl);
      } catch (err) {
        const failure = err as { code?: string; type?: string; message?: string };
        results.push({
          externalTemplateId,
          outcome: 'FAILED',
          templateId: null,
          version: null,
          errorCode: failure.type ?? failure.code ?? 'PROVIDER_FETCH_FAILED',
          errorMessage: failure.message ?? 'Failed to fetch template from provider.',
        });
      }
    }

    const allProductUids = [
      ...new Set(
        fetchedTemplates.flatMap((t) => t.variants.map((v) => v.externalProductUid)),
      ),
    ];

    let pricesByProductUid: Record<string, NormalizedMarketPrice> = {};
    if (allProductUids.length > 0) {
      try {
        pricesByProductUid = await this.activities.fetchProductUnitPrices({
          provider: input.provider as ProviderId,
          externalProductUids: allProductUids,
          country: input.country,
          currency: input.currency,
        });
      } catch (err) {
        const failure = err as { code?: string; type?: string; message?: string };
        for (const tpl of fetchedTemplates) {
          results.push({
            externalTemplateId: tpl.externalTemplateId,
            outcome: 'FAILED',
            templateId: null,
            version: null,
            errorCode: failure.type ?? failure.code ?? 'PROVIDER_PRICE_FAILED',
            errorMessage: failure.message ?? 'Failed to fetch provider unit prices.',
          });
        }
        await this.activities.recordIngestionRunState({
          runId: input.runId,
          status: 'FAILED',
          items: results,
        });
        return;
      }
    }

    for (const tpl of fetchedTemplates) {
      try {
        const previewAsset = await this.activities.mirrorPreviewAsset({
          provider: input.provider as ProviderId,
          externalTemplateId: tpl.externalTemplateId,
          sourceUrl: tpl.previewUrl,
        });

        const upserted = await this.activities.upsertIngestedBlankTemplate({
          runId: input.runId,
          template: tpl,
          pricesByProductUid,
          previewAsset,
          overwritePlacementOverrides: input.overwritePlacementOverrides,
          requestedBy: input.requestedBy,
        });

        results.push({
          externalTemplateId: upserted.externalTemplateId,
          outcome: upserted.outcome,
          templateId: upserted.templateId ?? null,
          version: upserted.version ?? null,
          errorCode: upserted.errorCode ?? null,
          errorMessage: upserted.errorMessage ?? null,
        });
      } catch (err) {
        const failure = err as { code?: string; type?: string; message?: string };
        results.push({
          externalTemplateId: tpl.externalTemplateId,
          outcome: 'FAILED',
          templateId: null,
          version: null,
          errorCode: failure.type ?? failure.code ?? 'TEMPLATE_UPSERT_FAILED',
          errorMessage: failure.message ?? 'Failed to upsert ingested template.',
        });
      }
    }

    const successCount = results.filter((r) => r.outcome !== 'FAILED').length;
    const failedCount = results.filter((r) => r.outcome === 'FAILED').length;
    let finalStatus: IngestionRunStatus = 'COMPLETED';
    if (successCount === 0 && failedCount > 0) {
      finalStatus = 'FAILED';
    } else if (failedCount > 0 && successCount > 0) {
      finalStatus = 'PARTIAL_SUCCESS';
    }

    await this.activities.recordIngestionRunState({
      runId: input.runId,
      status: finalStatus,
      items: results,
    });
  }
}

export class InProcessRawProductIngestionDispatcher
  implements RawProductIngestionDispatcherPort
{
  private readonly inFlight = new Set<Promise<void>>();

  public constructor(private readonly activities: CatalogRawProductActivities) {}

  public async dispatchIngestion(
    input: RawProductIngestionDispatchInput,
  ): Promise<void> {
    const task = this.executeIngestion(input).catch((err) => {
      logger.error({ runId: input.runId, err }, 'In-process raw product ingestion failed');
    });
    this.inFlight.add(task);
    void task.finally(() => {
      this.inFlight.delete(task);
    });
  }

  public async dispatchPriceEnrichment(
    input: RawProductPriceEnrichmentDispatchInput,
  ): Promise<void> {
    const task = this.executePriceEnrichment(input).catch((err) => {
      logger.error({ runId: input.runId, err }, 'In-process price enrichment failed');
    });
    this.inFlight.add(task);
    void task.finally(() => {
      this.inFlight.delete(task);
    });
  }

  public async drain(): Promise<void> {
    while (this.inFlight.size > 0) {
      await Promise.all([...this.inFlight]);
    }
  }

  private async executeIngestion(
    input: RawProductIngestionDispatchInput,
  ): Promise<void> {
    await this.activities.recordRawProductRunState({
      runId: input.runId,
      status: 'RUNNING',
      items: [],
    });

    const items: RawProductIngestionItemResultDto[] = [];
    try {
      const grouped = await this.activities.fetchAndGroupRawProducts({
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
          pricesByProductUid = await this.activities.fetchProductUnitPricesBestEffort({
            provider: input.provider,
            externalProductUids: representativeUids,
            country: input.country,
            currency: input.currency,
          });
        }
      }

      for (const family of grouped.families) {
        try {
          const item = await this.activities.upsertIngestedRawProductFamily({
            runId: input.runId,
            family,
            pricesByProductUid,
            requestedBy: input.requestedBy,
          });
          items.push(item);
        } catch (err) {
          const failure = err as { code?: string; type?: string; message?: string };
          items.push({
            externalFamilyKey: family.externalFamilyKey,
            familyTitle: family.name,
            outcome: 'FAILED',
            familyId: null,
            version: null,
            variantCount: family.variants.length,
            errorCode: failure.type ?? failure.code ?? 'RAW_FAMILY_UPSERT_FAILED',
            errorMessage: failure.message ?? 'Failed to upsert raw product family.',
          });
        }
      }
    } catch (err) {
      const failure = err as { code?: string; type?: string; message?: string };
      items.push({
        externalFamilyKey: input.catalogUid ?? 'raw-products',
        familyTitle: null,
        outcome: 'FAILED',
        familyId: null,
        version: null,
        variantCount: 0,
        errorCode: failure.type ?? failure.code ?? 'RAW_INGESTION_FAILED',
        errorMessage: failure.message ?? 'Raw product ingestion failed.',
      });
    }

    const succeeded = items.filter((i) => i.outcome !== 'FAILED').length;
    const failed = items.filter((i) => i.outcome === 'FAILED').length;
    const finalStatus: IngestionRunStatus =
      succeeded === 0 && failed > 0
        ? 'FAILED'
        : succeeded > 0 && failed > 0
          ? 'PARTIAL_SUCCESS'
          : 'COMPLETED';

    await this.activities.recordRawProductRunState({
      runId: input.runId,
      status: finalStatus,
      items,
    });
  }

  private async executePriceEnrichment(
    input: RawProductPriceEnrichmentDispatchInput,
  ): Promise<void> {
    await this.activities.recordRawProductRunState({
      runId: input.runId,
      status: 'RUNNING',
      items: [],
    });

    try {
      const loaded = await this.activities.loadRawProductFamilyForEnrichment({
        familyId: input.familyId,
      });

      const targetUids =
        input.variantProductUids && input.variantProductUids.length > 0
          ? loaded.productUids.filter((u) => input.variantProductUids?.includes(u))
          : loaded.productUids;

      const pricesByProductUid =
        targetUids.length > 0
          ? await this.activities.fetchProductUnitPricesBestEffort({
              provider: input.provider,
              externalProductUids: targetUids,
              country: input.country,
              currency: input.currency,
            })
          : {};

      const item = await this.activities.applyEnrichedRawProductPrices({
        runId: input.runId,
        familyId: input.familyId,
        pricesByProductUid,
        requestedBy: input.requestedBy,
      });

      await this.activities.recordRawProductRunState({
        runId: input.runId,
        status: item.outcome === 'FAILED' ? 'FAILED' : 'COMPLETED',
        items: [item],
      });
    } catch (err) {
      const failure = err as { code?: string; type?: string; message?: string };
      await this.activities.recordRawProductRunState({
        runId: input.runId,
        status: 'FAILED',
        items: [
          {
            externalFamilyKey: input.familyId,
            familyTitle: null,
            outcome: 'FAILED',
            familyId: input.familyId,
            version: null,
            variantCount: 0,
            errorCode: failure.type ?? failure.code ?? 'PRICE_ENRICHMENT_FAILED',
            errorMessage: failure.message ?? 'Price enrichment failed.',
          },
        ],
      });
    }
  }
}
