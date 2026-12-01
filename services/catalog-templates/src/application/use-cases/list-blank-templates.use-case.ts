import type { BlankTemplateDto } from '@cilqe/generated-types';
import type {
  BlankTemplateFilter,
  BlankTemplateRepository,
} from '../../domain/ports/blank-template.repository.js';

export class ListBlankTemplatesUseCase {
  public constructor(private readonly repository: BlankTemplateRepository) {}

  public async execute(filter?: BlankTemplateFilter): Promise<BlankTemplateDto[]> {
    const entities = await this.repository.findAll(filter);
    return entities.map((entity) => entity.toDto());
  }
}
