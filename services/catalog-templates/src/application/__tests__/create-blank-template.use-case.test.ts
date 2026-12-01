import { describe, expect, it } from 'vitest';
import type { BlankTemplate } from '../../domain/entities/blank-template.js';
import type { BlankTemplateRepository } from '../../domain/ports/blank-template.repository.js';
import { CreateBlankTemplateUseCase } from '../use-cases/create-blank-template.use-case.js';
import { ListBlankTemplatesUseCase } from '../use-cases/list-blank-templates.use-case.js';

class FakeBlankTemplateRepo implements BlankTemplateRepository {
  private readonly store = new Map<string, BlankTemplate>();

  async save(template: BlankTemplate): Promise<void> {
    this.store.set(template.id, template);
  }

  async findAll(): Promise<BlankTemplate[]> {
    return Array.from(this.store.values());
  }

  async findById(id: string): Promise<BlankTemplate | null> {
    return this.store.get(id) ?? null;
  }
}

describe('CreateBlankTemplateUseCase', () => {
  it('persists a valid blank template and lists it back', async () => {
    const repo = new FakeBlankTemplateRepo();
    const createUseCase = new CreateBlankTemplateUseCase(repo);
    const listUseCase = new ListBlankTemplatesUseCase(repo);

    const created = await createUseCase.execute({
      name: 'Unisex Heavyweight Tee',
      category: 't-shirt',
      gelatoProductUid: 'tee_gildan_5000_black',
      printAreas: [
        {
          name: 'front',
          widthInches: 12,
          heightInches: 16,
          minDpi: 300,
          xOffsetPx: 150,
          yOffsetPx: 120,
          bleedMarginPx: 24,
          safeMarginPx: 60,
        },
      ],
      baseCostCents: 1120,
      currency: 'USD',
    });

    expect(created.ok).toBe(true);
    const all = await listUseCase.execute();
    expect(all).toHaveLength(1);
    expect(all[0]?.gelatoProductUid).toBe('tee_gildan_5000_black');
  });
});
