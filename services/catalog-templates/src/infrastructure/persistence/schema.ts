import { integer, jsonb, pgSchema, text, timestamp } from 'drizzle-orm/pg-core';

export const catalogSchema = pgSchema('catalog');

export interface StoredPrintArea {
  name: string;
  widthInches: number;
  heightInches: number;
  minDpi: number;
  xOffsetPx: number;
  yOffsetPx: number;
  bleedMarginPx: number;
  safeMarginPx: number;
}

export const blankTemplatesTable = catalogSchema.table('blank_templates', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  category: text('category').notNull(),
  gelatoProductUid: text('gelato_product_uid').notNull(),
  printAreas: jsonb('print_areas').$type<StoredPrintArea[]>().notNull(),
  baseCostCents: integer('base_cost_cents').notNull(),
  currency: text('currency').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull(),
});
