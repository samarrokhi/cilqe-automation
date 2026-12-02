import type {
  IngestionRunStatus,
  ProviderId,
  RawProductFamilyDto,
  RawProductIngestionItemResultDto,
} from '@cilqe/generated-types';
import { and, desc, eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { RawProductFamily } from '../../domain/entities/raw-product-family.js';
import {
  matchesRawProductFamilySearch,
  paginateRawProductFamilies,
  type RawProductFamilyFilter,
  type RawProductFamilyPage,
  type RawProductFamilyRepository,
  type RawProductIngestionRunRepository,
  type RawProductRunRecord,
} from '../../domain/ports/raw-product-family.repository.js';
import * as schema from './schema.js';

export class DrizzleRawProductFamilyRepository implements RawProductFamilyRepository {
  public constructor(private readonly db: NodePgDatabase<typeof schema>) {}

  private buildConditions(filter?: RawProductFamilyFilter) {
    const conditions = [];
    if (filter?.provider) {
      conditions.push(eq(schema.rawProductFamiliesTable.provider, filter.provider));
    }
    if (filter?.catalogUid) {
      conditions.push(eq(schema.rawProductFamiliesTable.catalogUid, filter.catalogUid));
    }
    if (filter?.status) {
      conditions.push(eq(schema.rawProductFamiliesTable.status, filter.status));
    }
    return conditions;
  }

  private async hydrateFamilies(
    rows: Array<typeof schema.rawProductFamiliesTable.$inferSelect>,
  ): Promise<RawProductFamily[]> {
    const families: RawProductFamily[] = [];
    for (const row of rows) {
      const variants = await this.db
        .select()
        .from(schema.rawProductVariantsTable)
        .where(eq(schema.rawProductVariantsTable.familyId, row.id));
      families.push(this.toDomain(row, variants));
    }
    return families;
  }

  public async findAll(filter?: RawProductFamilyFilter): Promise<RawProductFamily[]> {
    const conditions = this.buildConditions(filter);
    const rows =
      conditions.length > 0
        ? await this.db
            .select()
            .from(schema.rawProductFamiliesTable)
            .where(and(...conditions))
            .orderBy(desc(schema.rawProductFamiliesTable.updatedAt))
        : await this.db
            .select()
            .from(schema.rawProductFamiliesTable)
            .orderBy(desc(schema.rawProductFamiliesTable.updatedAt));

    const hydrated = await this.hydrateFamilies(rows);
    return hydrated.filter((family) =>
      matchesRawProductFamilySearch(family, filter?.search),
    );
  }

  public async findPage(filter?: RawProductFamilyFilter): Promise<RawProductFamilyPage> {
    const limit = Math.min(100, Math.max(1, filter?.limit ?? 50));
    const offset = Math.max(0, filter?.offset ?? 0);

    if (filter?.search?.trim()) {
      const all = await this.findAll(filter);
      return paginateRawProductFamilies(all, limit, offset);
    }

    const conditions = this.buildConditions(filter);
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const countRows = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(schema.rawProductFamiliesTable)
      .where(whereClause);
    const total = countRows[0]?.total ?? 0;

    const rows = await this.db
      .select()
      .from(schema.rawProductFamiliesTable)
      .where(whereClause)
      .orderBy(desc(schema.rawProductFamiliesTable.updatedAt))
      .limit(limit)
      .offset(offset);

    const items = await this.hydrateFamilies(rows);
    return {
      items,
      total,
      limit,
      offset,
      hasMore: offset + items.length < total,
    };
  }

  public async findById(id: string): Promise<RawProductFamily | null> {
    const rows = await this.db
      .select()
      .from(schema.rawProductFamiliesTable)
      .where(eq(schema.rawProductFamiliesTable.id, id))
      .limit(1);
    const row = rows[0];
    if (!row) return null;

    const variants = await this.db
      .select()
      .from(schema.rawProductVariantsTable)
      .where(eq(schema.rawProductVariantsTable.familyId, row.id));
    return this.toDomain(row, variants);
  }

  public async findByProviderExternalFamilyKey(
    provider: ProviderId,
    externalFamilyKey: string,
  ): Promise<RawProductFamily | null> {
    const rows = await this.db
      .select()
      .from(schema.rawProductFamiliesTable)
      .where(
        and(
          eq(schema.rawProductFamiliesTable.provider, provider),
          eq(schema.rawProductFamiliesTable.externalFamilyKey, externalFamilyKey),
        ),
      )
      .limit(1);
    const row = rows[0];
    if (!row) return null;

    const variants = await this.db
      .select()
      .from(schema.rawProductVariantsTable)
      .where(eq(schema.rawProductVariantsTable.familyId, row.id));
    return this.toDomain(row, variants);
  }

  public async save(family: RawProductFamily): Promise<void> {
    const dto = family.toDto();
    await this.db.transaction(async (tx) => {
      await tx
        .insert(schema.rawProductFamiliesTable)
        .values({
          id: dto.id,
          provider: dto.provider,
          externalFamilyKey: dto.externalFamilyKey,
          catalogUid: dto.catalogUid,
          name: dto.name,
          category: dto.category,
          status: dto.status,
          version: dto.version,
          contentHash: dto.contentHash,
          familyAttributes: dto.familyAttributes,
          variantAxes: [...dto.variantAxes],
          lastSyncedAt: dto.lastSyncedAt,
          createdAt: dto.createdAt,
          updatedAt: dto.updatedAt,
        })
        .onConflictDoUpdate({
          target: schema.rawProductFamiliesTable.id,
          set: {
            catalogUid: dto.catalogUid,
            name: dto.name,
            category: dto.category,
            status: dto.status,
            version: dto.version,
            contentHash: dto.contentHash,
            familyAttributes: dto.familyAttributes,
            variantAxes: [...dto.variantAxes],
            lastSyncedAt: dto.lastSyncedAt,
            updatedAt: dto.updatedAt,
          },
        });

      for (const variant of dto.variants) {
        await tx
          .insert(schema.rawProductVariantsTable)
          .values({
            id: variant.id,
            familyId: dto.id,
            externalProductUid: variant.externalProductUid,
            status: variant.status,
            title: variant.title,
            options: { ...variant.options },
            colorHex: variant.colorHex,
            weightGrams:
              variant.weightGrams !== null ? Math.round(variant.weightGrams) : null,
            dimensions: [...variant.dimensions],
            isPrintable: variant.isPrintable,
            isStockable: variant.isStockable,
            supportedCountries: [...variant.supportedCountries],
            notSupportedCountries: [...variant.notSupportedCountries],
            isSelectedForOffers: variant.isSelectedForOffers,
            prices: [...variant.prices],
          })
          .onConflictDoUpdate({
            target: [
              schema.rawProductVariantsTable.familyId,
              schema.rawProductVariantsTable.externalProductUid,
            ],
            set: {
              status: variant.status,
              title: variant.title,
              options: { ...variant.options },
              colorHex: variant.colorHex,
              weightGrams:
                variant.weightGrams !== null ? Math.round(variant.weightGrams) : null,
              dimensions: [...variant.dimensions],
              isPrintable: variant.isPrintable,
              isStockable: variant.isStockable,
              supportedCountries: [...variant.supportedCountries],
              notSupportedCountries: [...variant.notSupportedCountries],
              isSelectedForOffers: variant.isSelectedForOffers,
              prices: [...variant.prices],
            },
          });
      }
    });
  }

  public async withFamilyLock<T>(
    provider: ProviderId,
    externalFamilyKey: string,
    fn: () => Promise<T>,
  ): Promise<T> {
    const lockKey = `raw:${provider}:${externalFamilyKey}`;
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`);
      await tx.execute(
        sql`SELECT id FROM catalog.raw_product_families WHERE provider = ${provider} AND external_family_key = ${externalFamilyKey} FOR UPDATE`,
      );
      return fn();
    });
  }

  private toDomain(
    row: typeof schema.rawProductFamiliesTable.$inferSelect,
    variants: Array<typeof schema.rawProductVariantsTable.$inferSelect>,
  ): RawProductFamily {
    const res = RawProductFamily.rehydrate({
      id: row.id,
      provider: row.provider,
      externalFamilyKey: row.externalFamilyKey,
      catalogUid: row.catalogUid,
      name: row.name,
      category: row.category,
      status: row.status,
      version: row.version,
      contentHash: row.contentHash,
      familyAttributes: row.familyAttributes,
      variantAxes: row.variantAxes,
      basePriceSummaries: [],
      variants: variants.map((v) => ({
        id: v.id,
        externalProductUid: v.externalProductUid,
        status: v.status,
        title: v.title,
        options: v.options,
        colorHex: v.colorHex ?? null,
        weightGrams: v.weightGrams ?? null,
        dimensions: v.dimensions,
        isPrintable: v.isPrintable ?? null,
        isStockable: v.isStockable ?? null,
        supportedCountries: v.supportedCountries,
        notSupportedCountries: v.notSupportedCountries,
        isSelectedForOffers: v.isSelectedForOffers,
        prices: v.prices,
      })) as RawProductFamilyDto['variants'],
      lastSyncedAt: row.lastSyncedAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
    if (!res.ok) throw res.error;
    return res.value;
  }
}

export class DrizzleRawProductIngestionRunRepository
  implements RawProductIngestionRunRepository
{
  public constructor(private readonly db: NodePgDatabase<typeof schema>) {}

  public async findById(runId: string): Promise<RawProductRunRecord | null> {
    const rows = await this.db
      .select()
      .from(schema.rawProductIngestionRunsTable)
      .where(eq(schema.rawProductIngestionRunsTable.runId, runId))
      .limit(1);
    const row = rows[0];
    return row ? this.toRecord(row) : null;
  }

  public async findByProviderAndIdempotencyKey(
    provider: ProviderId,
    idempotencyKey: string,
  ): Promise<RawProductRunRecord | null> {
    const rows = await this.db
      .select()
      .from(schema.rawProductIngestionRunsTable)
      .where(
        and(
          eq(schema.rawProductIngestionRunsTable.provider, provider),
          eq(schema.rawProductIngestionRunsTable.idempotencyKey, idempotencyKey),
        ),
      )
      .limit(1);
    const row = rows[0];
    return row ? this.toRecord(row) : null;
  }

  public async create(run: RawProductRunRecord): Promise<void> {
    await this.db.insert(schema.rawProductIngestionRunsTable).values({
      runId: run.runId,
      workflowId: run.workflowId,
      provider: run.provider,
      mode: run.mode,
      idempotencyKey: run.idempotencyKey,
      requestHash: run.requestHash,
      requestedBy: run.requestedBy,
      country: run.country,
      currency: run.currency,
      status: run.status,
      itemResults: [...run.items],
      createdAt: run.createdAt,
      updatedAt: run.updatedAt,
    });
  }

  public async updateState(
    runId: string,
    status: IngestionRunStatus,
    items: readonly RawProductIngestionItemResultDto[],
  ): Promise<void> {
    await this.db
      .update(schema.rawProductIngestionRunsTable)
      .set({
        status,
        itemResults: [...items],
        updatedAt: new Date().toISOString(),
      })
      .where(eq(schema.rawProductIngestionRunsTable.runId, runId));
  }

  private toRecord(
    row: typeof schema.rawProductIngestionRunsTable.$inferSelect,
  ): RawProductRunRecord {
    return {
      runId: row.runId,
      workflowId: row.workflowId,
      provider: row.provider,
      mode: row.mode,
      idempotencyKey: row.idempotencyKey,
      requestHash: row.requestHash,
      requestedBy: row.requestedBy,
      country: row.country,
      currency: row.currency,
      status: row.status,
      items: row.itemResults,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
