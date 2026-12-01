import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type { BlankTemplateRevisionDto } from '@cilqe/generated-types';
import type { BlankTemplateRepository } from '../../domain/ports/blank-template.repository.js';

export class ListTemplateRevisionsUseCase {
  public constructor(private readonly repository: BlankTemplateRepository) {}

  public async execute(templateId: string): Promise<Result<BlankTemplateRevisionDto[]>> {
    const existing = await this.repository.findById(templateId);
    if (!existing) {
      return err(
        new DomainError('TEMPLATE_NOT_FOUND', `BlankTemplate ${templateId} not found.`),
      );
    }
    const revisions = await this.repository.listRevisions(templateId);
    return ok(revisions);
  }
}
