import type { DomainError, Result } from '@cilqe/domain-primitives';
import type {
  NormalizedMarketPrice,
  NormalizedPreviewAsset,
  NormalizedProviderTemplate,
  TemplateSyncChildWorkflowResult,
} from '@cilqe/temporal-contracts';
import {
  BlankTemplate,
  type IngestTemplateCommand,
} from '../../domain/entities/blank-template.js';
import type { BlankTemplateRepository } from '../../domain/ports/blank-template.repository.js';

export interface UpsertIngestedTemplateInput {
  readonly runId: string;
  readonly template: NormalizedProviderTemplate;
  readonly pricesByProductUid: Record<string, NormalizedMarketPrice>;
  readonly previewAsset: NormalizedPreviewAsset | null;
  readonly overwritePlacementOverrides: boolean;
  readonly requestedBy: string;
}

export class UpsertIngestedTemplateUseCase {
  public constructor(private readonly repository: BlankTemplateRepository) {}

  public async execute(
    input: UpsertIngestedTemplateInput,
  ): Promise<Result<TemplateSyncChildWorkflowResult, DomainError>> {
    const variants: IngestTemplateCommand['variants'] = input.template.variants.map((v) => {
      const price = input.pricesByProductUid[v.externalProductUid];
      return {
        externalVariantId: v.externalVariantId,
        externalProductUid: v.externalProductUid,
        title: v.title,
        options: v.options,
        prices: price
          ? [
              {
                country: price.country,
                currency: price.currency,
                unitCostCents: price.unitCostCents,
              },
            ]
          : [],
        printAreas: v.printAreas,
      };
    });

    const cmd: IngestTemplateCommand = {
      provider: input.template.provider,
      externalTemplateId: input.template.externalTemplateId,
      name: input.template.name,
      category: input.template.inferredCategory,
      previewAsset: input.previewAsset,
      variants,
      overwritePlacementOverrides: input.overwritePlacementOverrides,
      runId: input.runId,
      actorId: input.requestedBy,
    };

    return this.repository.withTemplateLock(
      input.template.provider,
      input.template.externalTemplateId,
      async () => {
        const existing = await this.repository.findByProviderExternalId(
          input.template.provider,
          input.template.externalTemplateId,
        );

        if (!existing) {
          const created = BlankTemplate.ingestNew(cmd);
          if (!created.ok) return created;
          await this.repository.saveWithRevision(
            created.value.template,
            created.value.revision,
          );
          created.value.template.pullDomainEvents();
          return {
            ok: true,
            value: {
              externalTemplateId: created.value.template.externalTemplateId,
              outcome: 'CREATED',
              templateId: created.value.template.id,
              version: created.value.template.version,
            },
          };
        }

        const reingested = existing.reingest(cmd);
        if (!reingested.ok) return reingested;

        await this.repository.saveWithRevision(
          reingested.value.template,
          reingested.value.revision,
        );
        reingested.value.template.pullDomainEvents();

        return {
          ok: true,
          value: {
            externalTemplateId: reingested.value.template.externalTemplateId,
            outcome: reingested.value.outcome,
            templateId: reingested.value.template.id,
            version: reingested.value.template.version,
          },
        };
      },
    );
  }
}
