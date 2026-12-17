import type {
  ArtworkPackageDto,
  CreateMockupRenderJobRequest,
  MockupAssetDto,
  MockupRenderItemResultDto,
  MockupRenderJobDto,
  MockupRenderJobStatus,
  PaginatedArtworkPackagesResponseDto,
  PrintSpecDocumentDto,
  ProductReferencePhotoDto,
  StudioBlankBaseDto,
} from '@cilqe/generated-types';
import { and, desc, eq, ilike, inArray, sql, type SQL } from 'drizzle-orm';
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
import type {
  ListStudioBlankBasesQuery,
  StoredStudioBlankBaseRecord,
  StudioBlankBaseRepository,
} from '../../domain/ports/studio-blank-base.repository.js';
import type {
  PrintSpecDocumentRepository,
  StoredPrintSpecDocumentRecord,
} from '../../domain/ports/print-spec-document.repository.js';
import type {
  ListProductReferencePhotosQuery,
  ProductReferencePhotoRepository,
  StoredProductReferencePhotoRecord,
} from '../../domain/ports/product-reference-photo.repository.js';
import {
  artworkPackagesTable,
  mockupAssetsTable,
  mockupRenderJobsTable,
  printSpecDocumentsTable,
  productReferencePhotosTable,
  studioBlankBasesTable,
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
    ...(r.opaqueBackgroundWarning !== null && r.opaqueBackgroundWarning !== undefined
      ? { opaqueBackgroundWarning: r.opaqueBackgroundWarning === 1 }
      : {}),
    ...(r.preflightChecks.some((c) => c.hardBorderNearEdgeWarning === true)
      ? { hardBorderNearEdgeWarning: true }
      : {}),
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
      opaqueBackgroundWarning:
        pkg.opaqueBackgroundWarning === undefined
          ? null
          : pkg.opaqueBackgroundWarning
            ? 1
            : 0,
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
    if (query.jobId) {
      conditions.push(eq(mockupAssetsTable.jobId, query.jobId));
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

function mapStudioBlankBaseRow(
  r: typeof studioBlankBasesTable.$inferSelect,
): StudioBlankBaseDto {
  return {
    id: r.id,
    blankFamilyKey: r.blankFamilyKey ?? null,
    category: r.category,
    view: r.view,
    title: r.title,
    textilePattern: r.textilePattern,
    colorSlug: r.colorSlug ?? null,
    tintMode: r.tintMode,
    assetPackKeys: r.assetPackKeys,
    geometryCalibration: r.geometryCalibration,
    printZone: r.printZone,
    outputSizePx: r.outputSizePx,
    calibrationVersion: r.calibrationVersion,
    isActive: r.isActive === 1,
    createdAt: toIso(r.createdAt),
    updatedAt: toIso(r.updatedAt),
  };
}

export class DrizzleStudioBlankBaseRepository implements StudioBlankBaseRepository {
  public constructor(private readonly db: CreativeDb) {}

  public async findById(id: string): Promise<StudioBlankBaseDto | null> {
    const [row] = await this.db
      .select()
      .from(studioBlankBasesTable)
      .where(eq(studioBlankBasesTable.id, id));
    return row ? mapStudioBlankBaseRow(row) : null;
  }

  public async findByIdempotencyKey(
    idempotencyKey: string,
  ): Promise<StoredStudioBlankBaseRecord | null> {
    const [row] = await this.db
      .select()
      .from(studioBlankBasesTable)
      .where(eq(studioBlankBasesTable.idempotencyKey, idempotencyKey));
    if (!row) return null;
    return {
      dto: mapStudioBlankBaseRow(row),
      contentHash: row.contentHash,
      idempotencyKey: row.idempotencyKey,
      requestHash: row.requestHash,
      createdBy: row.createdBy,
    };
  }

  public async list(query: ListStudioBlankBasesQuery = {}): Promise<StudioBlankBaseDto[]> {
    const conditions: SQL[] = [];
    if (query.activeOnly !== false) {
      conditions.push(eq(studioBlankBasesTable.isActive, 1));
    }
    if (query.category) {
      conditions.push(eq(studioBlankBasesTable.category, query.category));
    }
    if (query.blankFamilyKey) {
      conditions.push(eq(studioBlankBasesTable.blankFamilyKey, query.blankFamilyKey));
    }
    if (query.view) {
      conditions.push(eq(studioBlankBasesTable.view, query.view.trim().toLowerCase()));
    }
    if (query.textilePattern) {
      conditions.push(eq(studioBlankBasesTable.textilePattern, query.textilePattern));
    }
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const rows = await this.db
      .select()
      .from(studioBlankBasesTable)
      .where(whereClause)
      .orderBy(desc(studioBlankBasesTable.createdAt));
    return rows.map(mapStudioBlankBaseRow);
  }

  public async save(
    base: StudioBlankBaseDto,
    meta: {
      contentHash: string;
      idempotencyKey: string | null;
      requestHash: string | null;
      createdBy: string;
    },
  ): Promise<void> {
    const now = new Date().toISOString();
    await this.db.insert(studioBlankBasesTable).values({
      id: base.id,
      blankFamilyKey: base.blankFamilyKey ?? null,
      category: base.category,
      view: base.view.trim().toLowerCase(),
      title: base.title,
      textilePattern: base.textilePattern ?? 'SOLID',
      colorSlug: base.colorSlug ?? null,
      tintMode: base.tintMode ?? 'RECOLOR',
      contentHash: meta.contentHash,
      assetPackKeys: base.assetPackKeys!,
      geometryCalibration: base.geometryCalibration!,
      printZone: base.printZone,
      outputSizePx: base.outputSizePx,
      calibrationVersion: base.calibrationVersion ?? 1,
      isActive: base.isActive === false ? 0 : 1,
      idempotencyKey: meta.idempotencyKey,
      requestHash: meta.requestHash,
      createdBy: meta.createdBy,
      createdAt: base.createdAt ?? now,
      updatedAt: base.updatedAt ?? now,
    });
  }

  public async update(base: StudioBlankBaseDto): Promise<void> {
    await this.db
      .update(studioBlankBasesTable)
      .set({
        title: base.title,
        textilePattern: base.textilePattern ?? 'SOLID',
        colorSlug: base.colorSlug ?? null,
        tintMode: base.tintMode ?? 'RECOLOR',
        printZone: base.printZone,
        geometryCalibration: base.geometryCalibration!,
        calibrationVersion: base.calibrationVersion ?? 1,
        isActive: base.isActive === false ? 0 : 1,
        updatedAt: base.updatedAt ?? new Date().toISOString(),
      })
      .where(eq(studioBlankBasesTable.id, base.id));
  }

  public async delete(id: string): Promise<boolean> {
    const deleted = await this.db
      .delete(studioBlankBasesTable)
      .where(eq(studioBlankBasesTable.id, id))
      .returning({ id: studioBlankBasesTable.id });
    return deleted.length > 0;
  }
}

function mapPrintSpecRow(
  r: typeof printSpecDocumentsTable.$inferSelect,
): PrintSpecDocumentDto {
  return {
    id: r.id,
    contentHash: r.contentHash,
    sourceFilename: r.sourceFilename,
    sourceMimeType: r.sourceMimeType,
    pageCount: r.pageCount,
    previewStorageKey: r.previewStorageKey,
    previewUrl: `/v1/print-specs/${r.id}/preview`,
    detectedAreas: r.detectedAreas,
    confidence: r.confidence,
    parserNotes: r.parserNotes,
    category: r.category ?? null,
    manufacturer: r.manufacturer ?? null,
    manufacturerSku: r.manufacturerSku ?? null,
    catalogUid: r.catalogUid ?? null,
    blankFamilyKey: r.blankFamilyKey ?? null,
    createdBy: r.createdBy,
    createdAt: toIso(r.createdAt),
  };
}

export class DrizzlePrintSpecDocumentRepository implements PrintSpecDocumentRepository {
  public constructor(private readonly db: CreativeDb) {}

  public async findById(id: string): Promise<PrintSpecDocumentDto | null> {
    const [row] = await this.db
      .select()
      .from(printSpecDocumentsTable)
      .where(eq(printSpecDocumentsTable.id, id));
    return row ? mapPrintSpecRow(row) : null;
  }

  public async findRecordById(id: string): Promise<StoredPrintSpecDocumentRecord | null> {
    const [row] = await this.db
      .select()
      .from(printSpecDocumentsTable)
      .where(eq(printSpecDocumentsTable.id, id));
    if (!row) return null;
    return {
      dto: mapPrintSpecRow(row),
      sourceStorageKey: row.sourceStorageKey,
      idempotencyKey: row.idempotencyKey,
      requestHash: row.requestHash,
    };
  }

  public async list(filter?: { ids?: readonly string[] }): Promise<PrintSpecDocumentDto[]> {
    const whereClause =
      filter?.ids && filter.ids.length > 0
        ? inArray(printSpecDocumentsTable.id, [...filter.ids])
        : undefined;
    const rows = await this.db
      .select()
      .from(printSpecDocumentsTable)
      .where(whereClause)
      .orderBy(desc(printSpecDocumentsTable.createdAt));
    return rows.map(mapPrintSpecRow);
  }

  public async findByIdempotencyKey(
    idempotencyKey: string,
  ): Promise<StoredPrintSpecDocumentRecord | null> {
    const [row] = await this.db
      .select()
      .from(printSpecDocumentsTable)
      .where(eq(printSpecDocumentsTable.idempotencyKey, idempotencyKey));
    if (!row) return null;
    return {
      dto: mapPrintSpecRow(row),
      sourceStorageKey: row.sourceStorageKey,
      idempotencyKey: row.idempotencyKey,
      requestHash: row.requestHash,
    };
  }

  public async save(
    doc: PrintSpecDocumentDto,
    meta: {
      sourceStorageKey: string;
      idempotencyKey: string | null;
      requestHash: string | null;
    },
  ): Promise<void> {
    await this.db.insert(printSpecDocumentsTable).values({
      id: doc.id,
      contentHash: doc.contentHash,
      sourceFilename: doc.sourceFilename,
      sourceMimeType: doc.sourceMimeType,
      pageCount: doc.pageCount,
      sourceStorageKey: meta.sourceStorageKey,
      previewStorageKey: doc.previewStorageKey,
      detectedAreas: doc.detectedAreas,
      confidence: doc.confidence,
      parserNotes: doc.parserNotes,
      category: doc.category ?? null,
      manufacturer: doc.manufacturer ?? null,
      manufacturerSku: doc.manufacturerSku ?? null,
      catalogUid: doc.catalogUid ?? null,
      blankFamilyKey: doc.blankFamilyKey ?? null,
      idempotencyKey: meta.idempotencyKey,
      requestHash: meta.requestHash,
      createdBy: doc.createdBy,
      createdAt: doc.createdAt,
    });
  }
}

function mapReferencePhotoRow(
  r: typeof productReferencePhotosTable.$inferSelect,
): ProductReferencePhotoDto {
  return {
    id: r.id,
    blankFamilyKey: r.blankFamilyKey,
    category: r.category,
    view: r.view,
    label: r.label,
    notes: r.notes ?? null,
    colorSlug: r.colorSlug ?? null,
    textilePattern: r.textilePattern ?? null,
    patternSubtype: r.patternSubtype ?? null,
    photoRole: r.photoRole ?? 'PRODUCT_BASE',
    contentHash: r.contentHash,
    storageKey: r.storageKey,
    mimeType: r.mimeType,
    widthPx: r.widthPx,
    heightPx: r.heightPx,
    imageUrl: `/v1/reference-photos/${r.id}/image`,
    createdBy: r.createdBy,
    createdAt: toIso(r.createdAt),
  };
}

export class DrizzleProductReferencePhotoRepository implements ProductReferencePhotoRepository {
  public constructor(private readonly db: CreativeDb) {}

  public async list(
    query: ListProductReferencePhotosQuery = {},
  ): Promise<ProductReferencePhotoDto[]> {
    const conditions: SQL[] = [];
    if (query.blankFamilyKey) {
      conditions.push(eq(productReferencePhotosTable.blankFamilyKey, query.blankFamilyKey));
    }
    if (query.view) {
      conditions.push(eq(productReferencePhotosTable.view, query.view.trim().toLowerCase()));
    }
    if (query.ids && query.ids.length > 0) {
      conditions.push(inArray(productReferencePhotosTable.id, [...query.ids]));
    }
    if (query.colorSlug) {
      conditions.push(
        eq(productReferencePhotosTable.colorSlug, query.colorSlug.trim().toLowerCase()),
      );
    }
    if (query.photoRole) {
      conditions.push(eq(productReferencePhotosTable.photoRole, query.photoRole));
    }
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const rows = await this.db
      .select()
      .from(productReferencePhotosTable)
      .where(whereClause)
      .orderBy(desc(productReferencePhotosTable.createdAt));
    return rows.map(mapReferencePhotoRow);
  }

  public async findById(id: string): Promise<ProductReferencePhotoDto | null> {
    const [row] = await this.db
      .select()
      .from(productReferencePhotosTable)
      .where(eq(productReferencePhotosTable.id, id));
    return row ? mapReferencePhotoRow(row) : null;
  }

  public async findByIdempotencyKey(
    idempotencyKey: string,
  ): Promise<StoredProductReferencePhotoRecord | null> {
    const [row] = await this.db
      .select()
      .from(productReferencePhotosTable)
      .where(eq(productReferencePhotosTable.idempotencyKey, idempotencyKey));
    if (!row) return null;
    return {
      dto: mapReferencePhotoRow(row),
      idempotencyKey: row.idempotencyKey,
      requestHash: row.requestHash,
    };
  }

  public async save(
    photo: ProductReferencePhotoDto,
    meta: {
      idempotencyKey: string | null;
      requestHash: string | null;
    },
  ): Promise<void> {
    await this.db.insert(productReferencePhotosTable).values({
      id: photo.id,
      blankFamilyKey: photo.blankFamilyKey,
      category: photo.category,
      view: photo.view,
      label: photo.label,
      notes: photo.notes ?? null,
      colorSlug: photo.colorSlug ?? null,
      textilePattern: photo.textilePattern ?? null,
      patternSubtype: photo.patternSubtype ?? null,
      photoRole: photo.photoRole ?? 'PRODUCT_BASE',
      contentHash: photo.contentHash,
      storageKey: photo.storageKey,
      mimeType: photo.mimeType,
      widthPx: photo.widthPx,
      heightPx: photo.heightPx,
      idempotencyKey: meta.idempotencyKey,
      requestHash: meta.requestHash,
      createdBy: photo.createdBy,
      createdAt: photo.createdAt,
    });
  }

  public async deleteById(id: string): Promise<boolean> {
    const deleted = await this.db
      .delete(productReferencePhotosTable)
      .where(eq(productReferencePhotosTable.id, id))
      .returning({ id: productReferencePhotosTable.id });
    return deleted.length > 0;
  }
}
