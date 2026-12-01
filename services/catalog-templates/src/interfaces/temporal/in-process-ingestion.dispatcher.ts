import type {
  IngestionItemResultDto,
  IngestionRunStatus,
  ProviderId,
} from '@cilqe/generated-types';
import { createLogger } from '@cilqe/observability';
import type {
  CatalogTemplateIngestionActivities,
  NormalizedMarketPrice,
  NormalizedProviderTemplate,
} from '@cilqe/temporal-contracts';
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
