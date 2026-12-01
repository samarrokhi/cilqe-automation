import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type { BlankTemplateDto } from '@cilqe/generated-types';
import type { BlankTemplateRepository } from '../../domain/ports/blank-template.repository.js';

export class GetBlankTemplateUseCase {
  public constructor(private readonly repository: BlankTemplateRepository) {}

  public async execute(id: string): Promise<Result<BlankTemplateDto>> {
    const found = await this.repository.findById(id);
    if (!found) {
      return err(new DomainError('TEMPLATE_NOT_FOUND', `BlankTemplate ${id} not found.`));
    }
    return ok(found.toDto());
  }
}
