import type { BlankTemplateRepository } from '../../domain/ports/blank-template.repository.js';
import {
  toBlankTemplateRecord,
  type BlankTemplateRecord,
} from './create-blank-template.use-case.js';

export class ListBlankTemplatesUseCase {
  constructor(private readonly repository: BlankTemplateRepository) {}

  public async execute(): Promise<BlankTemplateRecord[]> {
    const entities = await this.repository.findAll();
    return entities.map(toBlankTemplateRecord);
  }
}
