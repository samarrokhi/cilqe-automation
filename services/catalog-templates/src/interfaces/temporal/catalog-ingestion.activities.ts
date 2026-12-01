import { ApplicationFailure } from '@temporalio/activity';
import type { ProviderId } from '@cilqe/generated-types';
import type {
  CatalogTemplateIngestionActivities,
  NormalizedProviderTemplate,
} from '@cilqe/temporal-contracts';
import { UpsertIngestedTemplateUseCase } from '../../application/use-cases/upsert-ingested-template.use-case.js';
import type { AssetMirrorPort } from '../../domain/ports/asset-mirror.port.js';
import type { BlankTemplateRepository } from '../../domain/ports/blank-template.repository.js';
import type { IngestionRunRepository } from '../../domain/ports/ingestion-run.repository.js';
import {
  ProviderAdapterError,
  type ProviderTemplateAdapter,
} from '../../domain/ports/provider-template.adapter.js';

export interface CatalogActivitiesDeps {
  readonly adapters: ReadonlyMap<ProviderId, ProviderTemplateAdapter>;
  readonly assetMirror: AssetMirrorPort;
  readonly templateRepository: BlankTemplateRepository;
  readonly runRepository: IngestionRunRepository;
}

function getAdapter(
  adapters: ReadonlyMap<ProviderId, ProviderTemplateAdapter>,
  provider: ProviderId,
): ProviderTemplateAdapter {
  const adapter = adapters.get(provider);
  if (!adapter) {
    throw ApplicationFailure.nonRetryable(
      `Unsupported POD provider: ${provider}`,
      'UNSUPPORTED_PROVIDER',
    );
  }
  return adapter;
}

function rethrowAsTemporalFailure(err: unknown): never {
  if (err instanceof ProviderAdapterError) {
    if (err.retryable) {
      throw ApplicationFailure.retryable(err.message, err.code);
    }
    throw ApplicationFailure.nonRetryable(err.message, err.code);
  }
  throw err;
}

export function createCatalogTemplateIngestionActivities(
  deps: CatalogActivitiesDeps,
): CatalogTemplateIngestionActivities {
  const upsertUseCase = new UpsertIngestedTemplateUseCase(deps.templateRepository);

  return {
    async fetchAndNormalizeProviderTemplate(input): Promise<NormalizedProviderTemplate> {
      const adapter = getAdapter(deps.adapters, input.provider);
      try {
        return await adapter.fetchTemplate(input.externalTemplateId);
      } catch (err) {
        rethrowAsTemporalFailure(err);
      }
    },

    async fetchProductUnitPrices(input) {
      const adapter = getAdapter(deps.adapters, input.provider);
      try {
        return await adapter.fetchUnitPrices(
          input.externalProductUids,
          input.country,
          input.currency,
        );
      } catch (err) {
        rethrowAsTemporalFailure(err);
      }
    },

    async mirrorPreviewAsset(input) {
      return deps.assetMirror.mirrorPreviewImage({
        provider: input.provider,
        externalTemplateId: input.externalTemplateId,
        sourceUrl: input.sourceUrl,
      });
    },

    async upsertIngestedBlankTemplate(input) {
      const result = await upsertUseCase.execute(input);
      if (!result.ok) {
        throw ApplicationFailure.nonRetryable(result.error.message, result.error.code);
      }
      return result.value;
    },

    async recordIngestionRunState(input) {
      await deps.runRepository.updateState(input.runId, input.status, input.items);
    },
  };
}
