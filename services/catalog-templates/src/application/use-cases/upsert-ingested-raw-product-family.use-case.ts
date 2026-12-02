import { ok, type DomainError, type Result } from '@cilqe/domain-primitives';
import type {
  NormalizedMarketPrice,
  NormalizedRawProductFamily,
  RawProductIngestionItemStatus,
} from '@cilqe/temporal-contracts';
import {
  RawProductFamily,
  type IngestRawProductFamilyCommand,
} from '../../domain/entities/raw-product-family.js';
import type { RawProductFamilyRepository } from '../../domain/ports/raw-product-family.repository.js';

export interface UpsertIngestedRawProductFamilyInput {
  readonly runId: string;
  readonly family: NormalizedRawProductFamily;
  readonly pricesByProductUid: Record<string, NormalizedMarketPrice>;
  readonly requestedBy: string;
}

export class UpsertIngestedRawProductFamilyUseCase {
  public constructor(private readonly repository: RawProductFamilyRepository) {}

  public async execute(
    input: UpsertIngestedRawProductFamilyInput,
  ): Promise<Result<RawProductIngestionItemStatus, DomainError>> {
    const cmd: IngestRawProductFamilyCommand = {
      provider: input.family.provider,
      externalFamilyKey: input.family.externalFamilyKey,
      catalogUid: input.family.catalogUid,
      name: input.family.name,
      category: input.family.inferredCategory,
      familyAttributes: input.family.familyAttributes,
      variantAxes: input.family.variantAxes,
      mergeVariantsOnly: input.family.mergeVariantsOnly,
      variants: input.family.variants.map((v) => {
        const price = input.pricesByProductUid[v.externalProductUid];
        return {
          externalProductUid: v.externalProductUid,
          status: v.status,
          title: v.title,
          options: v.options,
          colorHex: v.colorHex,
          weightGrams: v.weightGrams,
          dimensions: v.dimensions,
          isPrintable: v.isPrintable,
          isStockable: v.isStockable,
          supportedCountries: v.supportedCountries,
          notSupportedCountries: v.notSupportedCountries,
          prices: price
            ? [
                {
                  country: price.country,
                  currency: price.currency,
                  unitCostCents: price.unitCostCents,
                },
              ]
            : [],
        };
      }),
    };

    return this.repository.withFamilyLock(
      input.family.provider,
      input.family.externalFamilyKey,
      async () => {
        const existing = await this.repository.findByProviderExternalFamilyKey(
          input.family.provider,
          input.family.externalFamilyKey,
        );

        if (!existing) {
          const created = RawProductFamily.createFromIngestion(cmd);
          if (!created.ok) return created;
          await this.repository.save(created.value);
          return ok({
            externalFamilyKey: created.value.externalFamilyKey,
            familyTitle: created.value.name,
            outcome: 'CREATED' as const,
            familyId: created.value.id,
            version: created.value.version,
            variantCount: created.value.variants.length,
            errorCode: null,
            errorMessage: null,
          });
        }

        const merged = existing.mergeIngestion(cmd);
        if (!merged.ok) return merged;
        await this.repository.save(merged.value.family);
        return ok({
          externalFamilyKey: merged.value.family.externalFamilyKey,
          familyTitle: merged.value.family.name,
          outcome: merged.value.outcome,
          familyId: merged.value.family.id,
          version: merged.value.family.version,
          variantCount: merged.value.family.variants.length,
          errorCode: null,
          errorMessage: null,
        });
      },
    );
  }
}
