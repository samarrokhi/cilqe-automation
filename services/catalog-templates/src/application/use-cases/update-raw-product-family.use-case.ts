import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type {
  BlankCategory,
  RawProductFamilyDto,
  RawProductFamilyStatus,
  RawProductVariantSelectionPatch,
} from '@cilqe/generated-types';
import type { RawProductFamilyRepository } from '../../domain/ports/raw-product-family.repository.js';

export interface UpdateRawProductFamilyInput {
  readonly id: string;
  readonly name?: string;
  readonly category?: BlankCategory;
  readonly status?: RawProductFamilyStatus;
  readonly variantSelections?: readonly RawProductVariantSelectionPatch[];
  readonly isAdmin: boolean;
}

export class UpdateRawProductFamilyUseCase {
  public constructor(private readonly repository: RawProductFamilyRepository) {}

  public async execute(
    input: UpdateRawProductFamilyInput,
  ): Promise<Result<RawProductFamilyDto>> {
    const found = await this.repository.findById(input.id);
    if (!found) {
      return err(
        new DomainError(
          'FAMILY_NOT_FOUND',
          `Raw product family ${input.id} not found.`,
        ),
      );
    }

    const updated = found.updateByOperator({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.variantSelections !== undefined
        ? { variantSelections: input.variantSelections }
        : {}),
      isAdmin: input.isAdmin,
    });
    if (!updated.ok) return updated;

    await this.repository.save(updated.value);
    return ok(updated.value.toDto());
  }
}
