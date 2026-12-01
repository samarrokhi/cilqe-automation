import type { DomainError, Result } from '@cilqe/domain-primitives';
import {
  BlankTemplate,
  type BlankCategory,
  type CreateBlankTemplateProps,
} from '../../domain/entities/blank-template.js';
import type { BlankTemplateRepository } from '../../domain/ports/blank-template.repository.js';

export interface BlankTemplateRecord {
  readonly id: string;
  readonly name: string;
  readonly category: BlankCategory;
  readonly gelatoProductUid: string;
  readonly printAreas: Array<{
    name: string;
    widthInches: number;
    heightInches: number;
    minDpi: number;
    xOffsetPx: number;
    yOffsetPx: number;
    bleedMarginPx: number;
    safeMarginPx: number;
  }>;
  readonly baseCostCents: number;
  readonly currency: string;
  readonly createdAt: string;
}

export function toBlankTemplateRecord(entity: BlankTemplate): BlankTemplateRecord {
  return {
    id: entity.id,
    name: entity.name,
    category: entity.category,
    gelatoProductUid: entity.gelatoProductUid.value,
    printAreas: entity.printAreas.map((area) => ({ ...area.value })),
    baseCostCents: entity.baseCost.cents,
    currency: entity.baseCost.currency,
    createdAt: entity.createdAt,
  };
}

export class CreateBlankTemplateUseCase {
  constructor(private readonly repository: BlankTemplateRepository) {}

  public async execute(
    input: CreateBlankTemplateProps,
  ): Promise<Result<BlankTemplateRecord, DomainError>> {
    const created = BlankTemplate.create(input);
    if (!created.ok) {
      return created;
    }

    await this.repository.save(created.value);
    created.value.pullDomainEvents();

    return { ok: true, value: toBlankTemplateRecord(created.value) };
  }
}
