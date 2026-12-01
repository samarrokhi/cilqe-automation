import type {
  BlankCategory,
  BlankTemplateDto,
  BlankTemplateStatus,
  IngestionItemResultDto,
  IngestionRunStatus,
  MarketPriceDto,
  PreviewAssetDto,
  PrintArea,
  ProviderId,
  RevisionChangeSource,
  TemplateDiffSummaryDto,
  TemplateVariantStatus,
} from '@cilqe/generated-types';
import {
  boolean,
  integer,
  jsonb,
  pgSchema,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const catalogSchema = pgSchema('catalog');

export const blankTemplatesTable = catalogSchema.table(
  'blank_templates',
  {
    id: text('id').primaryKey(),
    provider: text('provider').$type<ProviderId>().notNull(),
    externalTemplateId: text('external_template_id').notNull(),
    version: integer('version').notNull(),
    contentHash: text('content_hash').notNull(),
    name: text('name').notNull(),
    category: text('category').$type<BlankCategory>().notNull(),
    status: text('status').$type<BlankTemplateStatus>().notNull(),
    previewAsset: jsonb('preview_asset').$type<PreviewAssetDto | null>(),
    lastSyncedAt: timestamp('last_synced_at', { withTimezone: true, mode: 'string' }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).notNull(),
  },
  (t) => [
    uniqueIndex('blank_templates_provider_ext_uidx').on(t.provider, t.externalTemplateId),
  ],
);

export const blankTemplateVariantsTable = catalogSchema.table(
  'blank_template_variants',
  {
    id: text('id').primaryKey(),
    templateId: text('template_id')
      .notNull()
      .references(() => blankTemplatesTable.id, { onDelete: 'cascade' }),
    externalVariantId: text('external_variant_id').notNull(),
    externalProductUid: text('external_product_uid').notNull(),
    status: text('status').$type<TemplateVariantStatus>().notNull(),
    title: text('title').notNull(),
    options: jsonb('options').$type<Record<string, string>>().notNull(),
    prices: jsonb('prices').$type<MarketPriceDto[]>().notNull(),
    printAreas: jsonb('print_areas').$type<PrintArea[]>().notNull(),
  },
  (t) => [
    uniqueIndex('blank_template_variants_tpl_ext_uidx').on(t.templateId, t.externalVariantId),
  ],
);

export const blankTemplateRevisionsTable = catalogSchema.table(
  'blank_template_revisions',
  {
    id: text('id').primaryKey(),
    templateId: text('template_id')
      .notNull()
      .references(() => blankTemplatesTable.id, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    changeSource: text('change_source').$type<RevisionChangeSource>().notNull(),
    actorId: text('actor_id'),
    runId: text('run_id'),
    contentHash: text('content_hash').notNull(),
    breakingPrintChange: boolean('breaking_print_change').notNull().default(false),
    diffSummary: jsonb('diff_summary').$type<TemplateDiffSummaryDto>().notNull(),
    snapshot: jsonb('snapshot').$type<BlankTemplateDto>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull(),
  },
  (t) => [
    uniqueIndex('blank_template_revisions_tpl_ver_uidx').on(t.templateId, t.version),
  ],
);

export const templateIngestionRunsTable = catalogSchema.table(
  'template_ingestion_runs',
  {
    runId: text('run_id').primaryKey(),
    workflowId: text('workflow_id').notNull(),
    provider: text('provider').$type<ProviderId>().notNull(),
    idempotencyKey: text('idempotency_key').notNull(),
    requestHash: text('request_hash').notNull(),
    requestedBy: text('requested_by').notNull(),
    country: text('country').notNull(),
    currency: text('currency').notNull(),
    status: text('status').$type<IngestionRunStatus>().notNull(),
    requestedTemplateIds: jsonb('requested_template_ids').$type<string[]>().notNull(),
    itemResults: jsonb('item_results').$type<IngestionItemResultDto[]>().notNull(),
    overwritePlacementOverrides: boolean('overwrite_placement_overrides')
      .notNull()
      .default(false),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).notNull(),
  },
  (t) => [
    uniqueIndex('template_ingestion_runs_provider_idem_uidx').on(t.provider, t.idempotencyKey),
  ],
);
