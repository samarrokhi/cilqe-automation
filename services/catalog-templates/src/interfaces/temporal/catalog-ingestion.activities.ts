import { ApplicationFailure } from '@temporalio/activity';
import type { ProviderId } from '@cilqe/generated-types';
import type {
  CatalogRawProductActivities,
  CatalogTemplateIngestionActivities,
  NormalizedProviderTemplate,
} from '@cilqe/temporal-contracts';
import { ApplyEnrichedFamilyPricesUseCase } from '../../application/use-cases/apply-enriched-family-prices.use-case.js';
import { UpsertIngestedRawProductFamilyUseCase } from '../../application/use-cases/upsert-ingested-raw-product-family.use-case.js';
import { UpsertIngestedTemplateUseCase } from '../../application/use-cases/upsert-ingested-template.use-case.js';
import type { AssetMirrorPort } from '../../domain/ports/asset-mirror.port.js';
import type { BlankTemplateRepository } from '../../domain/ports/blank-template.repository.js';
import type { IngestionRunRepository } from '../../domain/ports/ingestion-run.repository.js';
import type { ProviderCatalogAdapter } from '../../domain/ports/provider-catalog.adapter.js';
import {
  ProviderAdapterError,
  type ProviderTemplateAdapter,
} from '../../domain/ports/provider-template.adapter.js';
import type {
  RawProductFamilyRepository,
  RawProductIngestionRunRepository,
} from '../../domain/ports/raw-product-family.repository.js';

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

export interface CatalogRawProductActivitiesDeps {
  readonly catalogAdapters: ReadonlyMap<ProviderId, ProviderCatalogAdapter>;
  readonly familyRepository: RawProductFamilyRepository;
  readonly runRepository: RawProductIngestionRunRepository;
}

function getCatalogAdapter(
  adapters: ReadonlyMap<ProviderId, ProviderCatalogAdapter>,
  provider: ProviderId,
): ProviderCatalogAdapter {
  const adapter = adapters.get(provider);
  if (!adapter) {
    throw ApplicationFailure.nonRetryable(
      `Unsupported POD provider: ${provider}`,
      'UNSUPPORTED_PROVIDER',
    );
  }
  return adapter;
}

export function createCatalogRawProductActivities(
  deps: CatalogRawProductActivitiesDeps,
): CatalogRawProductActivities {
  const upsertFamily = new UpsertIngestedRawProductFamilyUseCase(deps.familyRepository);
  const applyPrices = new ApplyEnrichedFamilyPricesUseCase(deps.familyRepository);

  return {
    async fetchAndGroupRawProducts(input) {
      const adapter = getCatalogAdapter(deps.catalogAdapters, input.provider);
      try {
        if (input.mode === 'catalog_filter') {
          if (!input.catalogUid?.trim()) {
            throw ApplicationFailure.nonRetryable(
              'catalogUid is required for catalog_filter ingestion.',
              'MISSING_CATALOG_UID',
            );
          }
          const families = await adapter.fetchAndGroupCatalogSearch({
            catalogUid: input.catalogUid,
            ...(input.attributeFilters !== undefined
              ? { attributeFilters: input.attributeFilters }
              : {}),
            ...(input.limit !== undefined ? { limit: input.limit } : {}),
            ...(input.offset !== undefined ? { offset: input.offset } : {}),
          });
          return { families, failedItems: [] };
        }

        return await adapter.fetchAndGroupProductUids(input.productUids ?? []);
      } catch (err) {
        rethrowAsTemporalFailure(err);
      }
    },

    async fetchProductUnitPricesBestEffort(input) {
      const adapter = getCatalogAdapter(deps.catalogAdapters, input.provider);
      try {
        return await adapter.fetchUnitPricesBestEffort(
          input.externalProductUids,
          input.country,
          input.currency,
        );
      } catch (err) {
        rethrowAsTemporalFailure(err);
      }
    },

    async upsertIngestedRawProductFamily(input) {
      const result = await upsertFamily.execute(input);
      if (!result.ok) {
        throw ApplicationFailure.nonRetryable(result.error.message, result.error.code);
      }
      return result.value;
    },

    async recordRawProductRunState(input) {
      await deps.runRepository.updateState(input.runId, input.status, input.items);
    },

    async loadRawProductFamilyForEnrichment(input) {
      const family = await deps.familyRepository.findById(input.familyId);
      if (!family) {
        throw ApplicationFailure.nonRetryable(
          `Raw product family ${input.familyId} not found.`,
          'FAMILY_NOT_FOUND',
        );
      }
      return {
        familyId: family.id,
        externalFamilyKey: family.externalFamilyKey,
        name: family.name,
        productUids: family.variants
          .filter((v) => v.status !== 'DISCONTINUED')
          .map((v) => v.externalProductUid),
      };
    },

    async applyEnrichedRawProductPrices(input) {
      const result = await applyPrices.execute(input);
      if (!result.ok) {
        throw ApplicationFailure.nonRetryable(result.error.message, result.error.code);
      }
      return result.value;
    },
  };
}
