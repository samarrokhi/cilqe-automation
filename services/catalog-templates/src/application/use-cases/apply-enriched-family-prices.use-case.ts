import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type { MarketPriceDto } from '@cilqe/generated-types';
import type {
  NormalizedMarketPrice,
  RawProductIngestionItemStatus,
} from '@cilqe/temporal-contracts';
import type { RawProductFamilyRepository } from '../../domain/ports/raw-product-family.repository.js';

export interface ApplyEnrichedFamilyPricesInput {
  readonly runId: string;
  readonly familyId: string;
  readonly pricesByProductUid: Record<string, NormalizedMarketPrice>;
  readonly requestedBy: string;
}

export class ApplyEnrichedFamilyPricesUseCase {
  public constructor(private readonly repository: RawProductFamilyRepository) {}

  public async execute(
    input: ApplyEnrichedFamilyPricesInput,
  ): Promise<Result<RawProductIngestionItemStatus, DomainError>> {
    const found = await this.repository.findById(input.familyId);
    if (!found) {
      return err(
        new DomainError(
          'FAMILY_NOT_FOUND',
          `Raw product family ${input.familyId} not found.`,
        ),
      );
    }

    return this.repository.withFamilyLock(
      found.provider,
      found.externalFamilyKey,
      async () => {
        const latest = (await this.repository.findById(input.familyId)) ?? found;
        const priceMap: Record<string, MarketPriceDto> = {};
        for (const [uid, p] of Object.entries(input.pricesByProductUid)) {
          priceMap[uid] = {
            country: p.country,
            currency: p.currency,
            unitCostCents: p.unitCostCents,
          };
        }

        const applied = latest.applyPrices(priceMap);
        if (!applied.ok) return applied;

        await this.repository.save(applied.value.family);
        return ok({
          externalFamilyKey: applied.value.family.externalFamilyKey,
          familyTitle: applied.value.family.name,
          outcome: applied.value.outcome,
          familyId: applied.value.family.id,
          version: applied.value.family.version,
          variantCount: applied.value.family.variants.length,
          errorCode: null,
          errorMessage: null,
        });
      },
    );
  }
}
