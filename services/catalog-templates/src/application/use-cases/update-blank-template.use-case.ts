import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type {
  BlankTemplateDto,
  UpdateBlankTemplateRequest,
} from '@cilqe/generated-types';
import type { BlankTemplateRepository } from '../../domain/ports/blank-template.repository.js';

export interface UpdateBlankTemplateInput extends UpdateBlankTemplateRequest {
  readonly id: string;
  readonly actorId: string;
  readonly isAdmin: boolean;
}

export class UpdateBlankTemplateUseCase {
  public constructor(private readonly repository: BlankTemplateRepository) {}

  public async execute(input: UpdateBlankTemplateInput): Promise<Result<BlankTemplateDto>> {
    if (input.status === 'ARCHIVED' && !input.isAdmin) {
      return err(
        new DomainError('FORBIDDEN_ARCHIVE', 'Only admin operators may archive a blank template.'),
      );
    }

    const existing = await this.repository.findById(input.id);
    if (!existing) {
      return err(new DomainError('TEMPLATE_NOT_FOUND', `BlankTemplate ${input.id} not found.`));
    }

    return this.repository.withTemplateLock(
      existing.provider,
      existing.externalTemplateId,
      async () => {
        const current = await this.repository.findById(input.id);
        if (!current) {
          return err(
            new DomainError('TEMPLATE_NOT_FOUND', `BlankTemplate ${input.id} not found.`),
          );
        }

        const updated = current.applyOperatorUpdate({
          actorId: input.actorId,
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.category !== undefined ? { category: input.category } : {}),
          ...(input.status !== undefined ? { status: input.status } : {}),
          ...(input.placementOverrides !== undefined
            ? { placementOverrides: input.placementOverrides }
            : {}),
        });
        if (!updated.ok) return err(updated.error);

        if (updated.value.changed) {
          await this.repository.saveWithRevision(current, updated.value.revision);
          current.pullDomainEvents();
        }

        return ok(current.toDto());
      },
    );
  }
}
