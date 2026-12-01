import type {
  IngestionItemResultDto,
  IngestionRunStatus,
  ProviderId,
} from '@cilqe/generated-types';
import { and, desc, eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import {
  BlankTemplate,
  type BlankTemplateRevision,
} from '../../domain/entities/blank-template.js';
import type {
  BlankTemplateFilter,
  BlankTemplateRepository,
} from '../../domain/ports/blank-template.repository.js';
import type {
  IngestionRunRecord,
  IngestionRunRepository,
} from '../../domain/ports/ingestion-run.repository.js';
import * as schema from './schema.js';

export class DrizzleBlankTemplateRepository implements BlankTemplateRepository {
  public constructor(private readonly db: NodePgDatabase<typeof schema>) {}

  public async findAll(filter?: BlankTemplateFilter): Promise<BlankTemplate[]> {
    const conditions = [];
    if (filter?.provider) {
      conditions.push(eq(schema.blankTemplatesTable.provider, filter.provider));
    }
    if (filter?.status) {
      conditions.push(eq(schema.blankTemplatesTable.status, filter.status));
    }

    const rows =
      conditions.length > 0
        ? await this.db
            .select()
            .from(schema.blankTemplatesTable)
            .where(and(...conditions))
        : await this.db.select().from(schema.blankTemplatesTable);

    const entities: BlankTemplate[] = [];
    for (const row of rows) {
      const variants = await this.db
        .select()
        .from(schema.blankTemplateVariantsTable)
        .where(eq(schema.blankTemplateVariantsTable.templateId, row.id));
      entities.push(this.toDomain(row, variants));
    }
    return entities;
  }

  public async findById(id: string): Promise<BlankTemplate | null> {
    const rows = await this.db
      .select()
      .from(schema.blankTemplatesTable)
      .where(eq(schema.blankTemplatesTable.id, id))
      .limit(1);
    const row = rows[0];
    if (!row) return null;

    const variants = await this.db
      .select()
      .from(schema.blankTemplateVariantsTable)
      .where(eq(schema.blankTemplateVariantsTable.templateId, row.id));
    return this.toDomain(row, variants);
  }

  public async findByProviderExternalId(
    provider: ProviderId,
    externalTemplateId: string,
  ): Promise<BlankTemplate | null> {
    const rows = await this.db
      .select()
      .from(schema.blankTemplatesTable)
      .where(
        and(
          eq(schema.blankTemplatesTable.provider, provider),
          eq(schema.blankTemplatesTable.externalTemplateId, externalTemplateId),
        ),
      )
      .limit(1);
    const row = rows[0];
    if (!row) return null;

    const variants = await this.db
      .select()
      .from(schema.blankTemplateVariantsTable)
      .where(eq(schema.blankTemplateVariantsTable.templateId, row.id));
    return this.toDomain(row, variants);
  }

  public async saveWithRevision(
    template: BlankTemplate,
    revision: BlankTemplateRevision | null,
  ): Promise<void> {
    const dto = template.toDto();
    await this.db.transaction(async (tx) => {
      await tx
        .insert(schema.blankTemplatesTable)
        .values({
          id: dto.id,
          provider: dto.provider,
          externalTemplateId: dto.externalTemplateId,
          version: dto.version,
          contentHash: dto.contentHash,
          name: dto.name,
          category: dto.category,
          status: dto.status,
          previewAsset: dto.previewAsset,
          lastSyncedAt: dto.lastSyncedAt,
          createdAt: dto.createdAt,
          updatedAt: dto.updatedAt,
        })
        .onConflictDoUpdate({
          target: schema.blankTemplatesTable.id,
          set: {
            version: dto.version,
            contentHash: dto.contentHash,
            name: dto.name,
            category: dto.category,
            status: dto.status,
            previewAsset: dto.previewAsset,
            lastSyncedAt: dto.lastSyncedAt,
            updatedAt: dto.updatedAt,
          },
        });

      for (const variant of dto.variants) {
        await tx
          .insert(schema.blankTemplateVariantsTable)
          .values({
            id: variant.id,
            templateId: dto.id,
            externalVariantId: variant.externalVariantId,
            externalProductUid: variant.externalProductUid,
            status: variant.status,
            title: variant.title,
            options: { ...variant.options },
            prices: [...variant.prices],
            printAreas: [...variant.printAreas],
          })
          .onConflictDoUpdate({
            target: [
              schema.blankTemplateVariantsTable.templateId,
              schema.blankTemplateVariantsTable.externalVariantId,
            ],
            set: {
              externalProductUid: variant.externalProductUid,
              status: variant.status,
              title: variant.title,
              options: { ...variant.options },
              prices: [...variant.prices],
              printAreas: [...variant.printAreas],
            },
          });
      }

      if (revision) {
        await tx.insert(schema.blankTemplateRevisionsTable).values({
          id: revision.id,
          templateId: revision.templateId,
          version: revision.version,
          changeSource: revision.changeSource,
          actorId: revision.actorId,
          runId: revision.runId,
          contentHash: revision.contentHash,
          breakingPrintChange: revision.breakingPrintChange,
          diffSummary: revision.diffSummary,
          snapshot: revision.snapshot,
          createdAt: revision.createdAt,
        });
      }
    });
  }

  public async listRevisions(templateId: string): Promise<BlankTemplateRevision[]> {
    const rows = await this.db
      .select()
      .from(schema.blankTemplateRevisionsTable)
      .where(eq(schema.blankTemplateRevisionsTable.templateId, templateId))
      .orderBy(desc(schema.blankTemplateRevisionsTable.version));

    return rows.map((row) => ({
      id: row.id,
      templateId: row.templateId,
      version: row.version,
      changeSource: row.changeSource,
      actorId: row.actorId ?? null,
      runId: row.runId ?? null,
      contentHash: row.contentHash,
      breakingPrintChange: row.breakingPrintChange,
      diffSummary: row.diffSummary,
      snapshot: row.snapshot,
      createdAt: row.createdAt,
    }));
  }

  public async withTemplateLock<T>(
    provider: ProviderId,
    externalTemplateId: string,
    fn: () => Promise<T>,
  ): Promise<T> {
    const lockKey = `${provider}:${externalTemplateId}`;
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`);
      await tx.execute(
        sql`SELECT id FROM catalog.blank_templates WHERE provider = ${provider} AND external_template_id = ${externalTemplateId} FOR UPDATE`,
      );
      return fn();
    });
  }

  private toDomain(
    row: typeof schema.blankTemplatesTable.$inferSelect,
    variants: Array<typeof schema.blankTemplateVariantsTable.$inferSelect>,
  ): BlankTemplate {
    const res = BlankTemplate.rehydrate({
      id: row.id,
      provider: row.provider,
      externalTemplateId: row.externalTemplateId,
      version: row.version,
      contentHash: row.contentHash,
      name: row.name,
      category: row.category,
      status: row.status,
      previewAsset: row.previewAsset ?? null,
      variants: variants.map((v) => ({
        id: v.id,
        externalVariantId: v.externalVariantId,
        externalProductUid: v.externalProductUid,
        status: v.status,
        title: v.title,
        options: v.options,
        prices: v.prices as BlankTemplateRevision['snapshot']['variants'][number]['prices'],
        printAreas: v.printAreas as BlankTemplateRevision['snapshot']['variants'][number]['printAreas'],
      })) as BlankTemplateRevision['snapshot']['variants'],
      lastSyncedAt: row.lastSyncedAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
    if (!res.ok) throw res.error;
    return res.value;
  }
}

export class DrizzleIngestionRunRepository implements IngestionRunRepository {
  public constructor(private readonly db: NodePgDatabase<typeof schema>) {}

  public async findById(runId: string): Promise<IngestionRunRecord | null> {
    const rows = await this.db
      .select()
      .from(schema.templateIngestionRunsTable)
      .where(eq(schema.templateIngestionRunsTable.runId, runId))
      .limit(1);
    const row = rows[0];
    return row ? this.toRecord(row) : null;
  }

  public async findByProviderAndIdempotencyKey(
    provider: ProviderId,
    idempotencyKey: string,
  ): Promise<IngestionRunRecord | null> {
    const rows = await this.db
      .select()
      .from(schema.templateIngestionRunsTable)
      .where(
        and(
          eq(schema.templateIngestionRunsTable.provider, provider),
          eq(schema.templateIngestionRunsTable.idempotencyKey, idempotencyKey),
        ),
      )
      .limit(1);
    const row = rows[0];
    return row ? this.toRecord(row) : null;
  }

  public async create(run: IngestionRunRecord): Promise<void> {
    await this.db.insert(schema.templateIngestionRunsTable).values({
      runId: run.runId,
      workflowId: run.workflowId,
      provider: run.provider,
      idempotencyKey: run.idempotencyKey,
      requestHash: run.requestHash,
      requestedBy: run.requestedBy,
      country: run.country,
      currency: run.currency,
      status: run.status,
      requestedTemplateIds: [...run.requestedTemplateIds],
      itemResults: [...run.items],
      overwritePlacementOverrides: run.overwritePlacementOverrides,
      createdAt: run.createdAt,
      updatedAt: run.updatedAt,
    });
  }

  public async updateState(
    runId: string,
    status: IngestionRunStatus,
    items: readonly IngestionItemResultDto[],
  ): Promise<void> {
    await this.db
      .update(schema.templateIngestionRunsTable)
      .set({
        status,
        itemResults: [...items],
        updatedAt: new Date().toISOString(),
      })
      .where(eq(schema.templateIngestionRunsTable.runId, runId));
  }

  private toRecord(row: typeof schema.templateIngestionRunsTable.$inferSelect): IngestionRunRecord {
    return {
      runId: row.runId,
      workflowId: row.workflowId,
      provider: row.provider,
      idempotencyKey: row.idempotencyKey,
      requestHash: row.requestHash,
      requestedBy: row.requestedBy,
      country: row.country,
      currency: row.currency,
      status: row.status,
      requestedTemplateIds: row.requestedTemplateIds,
      items: row.itemResults,
      overwritePlacementOverrides: row.overwritePlacementOverrides,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
