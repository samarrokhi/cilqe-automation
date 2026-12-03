import type {
  ArtworkPackageDto,
  CreateMockupRenderJobRequest,
  MockupAssetDto,
  MockupRenderItemResultDto,
  MockupRenderJobDto,
  MockupRenderJobStatus,
  PaginatedArtworkPackagesResponseDto,
} from '@cilqe/generated-types';
import { and, desc, eq, ilike, sql, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type {
  ArtworkPackageRepository,
  ListArtworkPackagesQuery,
  StoredArtworkPackageRecord,
} from '../../domain/ports/artwork-package.repository.js';
import type {
  ListMockupsQuery,
  MockupRepository,
  StoredMockupJobRecord,
} from '../../domain/ports/mockup.repository.js';
import {
  artworkPackagesTable,
  mockupAssetsTable,
  mockupRenderJobsTable,
} from './schema.js';
import type * as schema from './schema.js';

export type CreativeDb = NodePgDatabase<typeof schema>;

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function mapArtworkRow(r: typeof artworkPackagesTable.$inferSelect): ArtworkPackageDto {
  return {
    id: r.id,
    title: r.title,
    contentHash: r.contentHash,
    storageKey: r.storageKey,
    thumbnailKey: r.thumbnailKey,
    mimeType: r.mimeType,
    widthPx: r.widthPx,
    heightPx: r.heightPx,
    hasAlpha: r.hasAlpha === 1,
    colorSpace: r.colorSpace,
    fileSizeBytes: r.fileSizeBytes,
    compatibleProfileIds: r.compatibleProfileIds,
    preflightChecks: r.preflightChecks,
    uploadedBy: r.uploadedBy,
    createdAt: toIso(r.createdAt),
  };
}

export class DrizzleArtworkPackageRepository implements ArtworkPackageRepository {
  public constructor(private readonly db: CreativeDb) {}

  public async findById(id: string): Promise<ArtworkPackageDto | null> {
    const [row] = await this.db
      .select()
      .from(artworkPackagesTable)
      .where(eq(artworkPackagesTable.id, id));
    return row ? mapArtworkRow(row) : null;
  }

  public async findByIdempotencyKey(
    idempotencyKey: string,
  ): Promise<StoredArtworkPackageRecord | null> {
    const [row] = await this.db
      .select()
      .from(artworkPackagesTable)
      .where(eq(artworkPackagesTable.idempotencyKey, idempotencyKey));
    if (!row) return null;
    return {
      dto: mapArtworkRow(row),
      idempotencyKey: row.idempotencyKey,
      requestHash: row.requestHash,
    };
  }

  public async list(
    query: ListArtworkPackagesQuery,
  ): Promise<PaginatedArtworkPackagesResponseDto> {
    const conditions: SQL[] = [];
    if (query.search?.trim()) {
      conditions.push(ilike(artworkPackagesTable.title, `%${query.search.trim()}%`));
    }
    if (query.profileId?.trim()) {
      conditions.push(
        sql`${artworkPackagesTable.compatibleProfileIds} @> ${JSON.stringify([query.profileId.trim()])}::jsonb`,
      );
    }
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const [countRow] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(artworkPackagesTable)
      .where(whereClause);
    const total = countRow?.count ?? 0;

    const rows = await this.db
      .select()
      .from(artworkPackagesTable)
      .where(whereClause)
      .orderBy(desc(artworkPackagesTable.createdAt))
      .limit(query.limit)
      .offset(query.offset);

    const items = rows.map(mapArtworkRow);
    return {
      items,
      total,
      limit: query.limit,
      offset: query.offset,
      hasMore: query.offset + items.length < total,
    };
  }

  public async save(
    pkg: ArtworkPackageDto,
    meta: { idempotencyKey: string | null; requestHash: string | null },
  ): Promise<void> {
    await this.db.insert(artworkPackagesTable).values({
      id: pkg.id,
      title: pkg.title,
      contentHash: pkg.contentHash,
      storageKey: pkg.storageKey,
      thumbnailKey: pkg.thumbnailKey,
      mimeType: pkg.mimeType,
      widthPx: pkg.widthPx,
      heightPx: pkg.heightPx,
      hasAlpha: pkg.hasAlpha ? 1 : 0,
      colorSpace: pkg.colorSpace,
      fileSizeBytes: pkg.fileSizeBytes,
      compatibleProfileIds: pkg.compatibleProfileIds,
      preflightChecks: pkg.preflightChecks,
      idempotencyKey: meta.idempotencyKey,
      requestHash: meta.requestHash,
      uploadedBy: pkg.uploadedBy,
      createdAt: pkg.createdAt,
    });
  }

  public async delete(id: string): Promise<boolean> {
    const deleted = await this.db
      .delete(artworkPackagesTable)
      .where(eq(artworkPackagesTable.id, id))
      .returning({ id: artworkPackagesTable.id });
    return deleted.length > 0;
  }
}

function mapJobRow(r: typeof mockupRenderJobsTable.$inferSelect): MockupRenderJobDto {
  return {
    jobId: r.jobId,
    workflowId: r.workflowId,
    idempotencyKey: r.idempotencyKey,
    targetType: r.targetType,
    targetId: r.targetId,
    status: r.status,
    requestedBy: r.requestedBy,
    items: r.items,
    createdAt: toIso(r.createdAt),
    updatedAt: toIso(r.updatedAt),
  };
}

function mapMockupRow(r: typeof mockupAssetsTable.$inferSelect): MockupAssetDto {
  return {
    id: r.id,
    jobId: r.jobId,
    kind: r.kind,
    scenePreset: r.scenePreset ?? null,
    colorHex: r.colorHex,
    view: r.view,
    contentHash: r.contentHash,
    storageKey: r.storageKey,
    mimeType: r.mimeType,
    widthPx: r.widthPx,
    heightPx: r.heightPx,
    offerId: r.offerId ?? null,
    bundleItemId: r.bundleItemId ?? null,
    artworkPackageId: r.artworkPackageId,
    createdAt: toIso(r.createdAt),
  };
}

export class DrizzleMockupRepository implements MockupRepository {
  public constructor(private readonly db: CreativeDb) {}

  public async findJobById(jobId: string): Promise<MockupRenderJobDto | null> {
    const [row] = await this.db
      .select()
      .from(mockupRenderJobsTable)
      .where(eq(mockupRenderJobsTable.jobId, jobId));
    return row ? mapJobRow(row) : null;
  }

  public async findJobByIdempotencyKey(
    idempotencyKey: string,
  ): Promise<StoredMockupJobRecord | null> {
    const [row] = await this.db
      .select()
      .from(mockupRenderJobsTable)
      .where(eq(mockupRenderJobsTable.idempotencyKey, idempotencyKey));
    if (!row) return null;
    return {
      dto: mapJobRow(row),
      requestHash: row.requestHash,
      payload: row.payload,
    };
  }

  public async createJob(
    job: MockupRenderJobDto,
    requestHash: string,
    payload: CreateMockupRenderJobRequest,
  ): Promise<void> {
    await this.db.insert(mockupRenderJobsTable).values({
      jobId: job.jobId,
      workflowId: job.workflowId,
      idempotencyKey: job.idempotencyKey,
      requestHash,
      targetType: job.targetType,
      targetId: job.targetId,
      status: job.status,
      requestedBy: job.requestedBy,
      payload,
      items: job.items,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
    });
  }

  public async updateJobState(
    jobId: string,
    status: MockupRenderJobStatus,
    items: readonly MockupRenderItemResultDto[],
  ): Promise<void> {
    await this.db
      .update(mockupRenderJobsTable)
      .set({
        status,
        items: [...items],
        updatedAt: new Date().toISOString(),
      })
      .where(eq(mockupRenderJobsTable.jobId, jobId));
  }

  public async saveMockupAsset(asset: MockupAssetDto): Promise<void> {
    await this.db.insert(mockupAssetsTable).values({
      id: asset.id,
      jobId: asset.jobId,
      kind: asset.kind,
      scenePreset: asset.scenePreset,
      colorHex: asset.colorHex,
      view: asset.view,
      contentHash: asset.contentHash,
      storageKey: asset.storageKey,
      mimeType: asset.mimeType,
      widthPx: asset.widthPx,
      heightPx: asset.heightPx,
      offerId: asset.offerId,
      bundleItemId: asset.bundleItemId,
      artworkPackageId: asset.artworkPackageId,
      createdAt: asset.createdAt,
    });
  }

  public async findMockupById(id: string): Promise<MockupAssetDto | null> {
    const [row] = await this.db
      .select()
      .from(mockupAssetsTable)
      .where(eq(mockupAssetsTable.id, id));
    return row ? mapMockupRow(row) : null;
  }

  public async listMockups(query: ListMockupsQuery): Promise<MockupAssetDto[]> {
    const conditions: SQL[] = [];
    if (query.offerId) {
      conditions.push(eq(mockupAssetsTable.offerId, query.offerId));
    }
    if (query.bundleItemId) {
      conditions.push(eq(mockupAssetsTable.bundleItemId, query.bundleItemId));
    }
    if (query.artworkPackageId) {
      conditions.push(eq(mockupAssetsTable.artworkPackageId, query.artworkPackageId));
    }
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const rows = await this.db
      .select()
      .from(mockupAssetsTable)
      .where(whereClause)
      .orderBy(desc(mockupAssetsTable.createdAt));
    return rows.map(mapMockupRow);
  }

  public async deleteMockup(id: string): Promise<boolean> {
    const deleted = await this.db
      .delete(mockupAssetsTable)
      .where(eq(mockupAssetsTable.id, id))
      .returning({ id: mockupAssetsTable.id });
    return deleted.length > 0;
  }
}
