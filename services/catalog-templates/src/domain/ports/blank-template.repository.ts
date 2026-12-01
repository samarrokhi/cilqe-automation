import type { BlankTemplate } from '../entities/blank-template.js';

export interface BlankTemplateRepository {
  save(template: BlankTemplate): Promise<void>;
  findAll(): Promise<BlankTemplate[]>;
  findById(id: string): Promise<BlankTemplate | null>;
}
