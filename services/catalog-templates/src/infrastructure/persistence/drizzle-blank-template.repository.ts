import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import {
  BlankTemplate,
  type BlankCategory,
} from '../../domain/entities/blank-template.js';
import type { BlankTemplateRepository } from '../../domain/ports/blank-template.repository.js';
import { blankTemplatesTable } from './schema.js';

export class DrizzleBlankTemplateRepository implements BlankTemplateRepository {
  constructor(private readonly db: NodePgDatabase) {}

  public async save(template: BlankTemplate): Promise<void> {
    await this.db
      .insert(blankTemplatesTable)
      .values({
        id: template.id,
        name: template.name,
        category: template.category,
        gelatoProductUid: template.gelatoProductUid.value,
        printAreas: template.printAreas.map((area) => ({ ...area.value })),
        baseCostCents: template.baseCost.cents,
        currency: template.baseCost.currency,
        createdAt: template.createdAt,
      })
      .onConflictDoUpdate({
        target: blankTemplatesTable.id,
        set: {
          name: template.name,
          category: template.category,
          gelatoProductUid: template.gelatoProductUid.value,
          printAreas: template.printAreas.map((area) => ({ ...area.value })),
          baseCostCents: template.baseCost.cents,
          currency: template.baseCost.currency,
        },
      });
  }

  public async findAll(): Promise<BlankTemplate[]> {
    const rows = await this.db.select().from(blankTemplatesTable);
    return rows.map((row) => this.toDomain(row));
  }

  public async findById(id: string): Promise<BlankTemplate | null> {
    const rows = await this.db
      .select()
      .from(blankTemplatesTable)
      .where(eq(blankTemplatesTable.id, id))
      .limit(1);
    const row = rows[0];
    return row ? this.toDomain(row) : null;
  }

  private toDomain(row: typeof blankTemplatesTable.$inferSelect): BlankTemplate {
    const result = BlankTemplate.rehydrate({
      id: row.id,
      name: row.name,
      category: row.category as BlankCategory,
      gelatoProductUid: row.gelatoProductUid,
      printAreas: row.printAreas,
      baseCostCents: row.baseCostCents,
      currency: row.currency,
      createdAt: row.createdAt,
    });
    if (!result.ok) {
      throw result.error;
    }
    return result.value;
  }
}
