import type { BlankTemplate } from '../../domain/entities/blank-template.js';
import type { BlankTemplateRepository } from '../../domain/ports/blank-template.repository.js';

export class InMemoryBlankTemplateRepository implements BlankTemplateRepository {
  private readonly items = new Map<string, BlankTemplate>();

  public async save(template: BlankTemplate): Promise<void> {
    this.items.set(template.id, template);
  }

  public async findAll(): Promise<BlankTemplate[]> {
    return Array.from(this.items.values());
  }

  public async findById(id: string): Promise<BlankTemplate | null> {
    return this.items.get(id) ?? null;
  }
}
