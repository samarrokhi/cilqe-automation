import type { ProductBundleItemDto, SampleVerificationRecordDto } from '@cilqe/generated-types';
import { and, asc, desc, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { ProductBundle } from '../../domain/entities/product-bundle.js';
import { ProductOffer } from '../../domain/entities/product-offer.js';
import { CilqeProductTemplate } from '../../domain/entities/product-template.js';
import type {
  ProductBundleFilter,
  ProductBundlePage,
  ProductBundleRepository,
} from '../../domain/ports/product-bundle.repository.js';
import type {
  ProductOfferFilter,
  ProductOfferPage,
  ProductOfferRepository,
} from '../../domain/ports/product-offer.repository.js';
import type {
  ProductTemplateFilter,
  ProductTemplatePage,
  ProductTemplateRepository,
  StoredProductTemplateRecord,
} from '../../domain/ports/product-template.repository.js';
import type {
  SampleVerificationRepository,
  StoredSampleVerificationRecord,
} from '../../domain/ports/sample-verification.repository.js';
import {
  productBundleItemsTable,
  productBundlesTable,
  productOffersTable,
  productTemplatesTable,
  templateSampleVerificationsTable,
} from './schema.js';
import type * as schema from './schema.js';

export type MerchandisingDb = NodePgDatabase<typeof schema>;

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export class DrizzleProductOfferRepository implements ProductOfferRepository {
  public constructor(private readonly db: MerchandisingDb) {}

  public async findPage(filter?: ProductOfferFilter): Promise<ProductOfferPage> {
    const limit = Math.min(100, Math.max(1, filter?.limit ?? 24));
    const offset = Math.max(0, filter?.offset ?? 0);

    const conditions: SQL[] = [];
    if (filter?.country) {
      conditions.push(eq(productOffersTable.country, filter.country.trim().toUpperCase()));
    }
    if (filter?.currency) {
      conditions.push(eq(productOffersTable.currency, filter.currency.trim().toUpperCase()));
    }
    if (filter?.search?.trim()) {
      const pattern = `%${filter.search.trim()}%`;
      conditions.push(
        or(
          ilike(productOffersTable.title, pattern),
          ilike(productOffersTable.familyName, pattern),
          ilike(productOffersTable.brand, pattern),
        )!,
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const [countRow] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(productOffersTable)
      .where(whereClause);
    const total = countRow?.count ?? 0;

    const rows = await this.db
      .select()
      .from(productOffersTable)
      .where(whereClause)
      .orderBy(desc(productOffersTable.updatedAt))
      .limit(limit)
      .offset(offset);

    const items = rows.map((r) => {
      const res = ProductOffer.rehydrate({
        id: r.id,
        title: r.title,
        status: r.status ?? 'DRAFT',
        provider: r.provider,
        catalogUid: r.catalogUid,
        externalFamilyKey: r.externalFamilyKey,
        country: r.country,
        currency: r.currency,
        familyName: r.familyName,
        brand: r.brand ?? null,
        printPlacementLabel: r.printPlacementLabel ?? null,
        fabricSummary: r.fabricSummary ?? null,
        familyAttributes: r.familyAttributes,
        variantAxes: r.variantAxes,
        variants: r.variants,
        pricing: r.pricing ?? null,
        marginSummary: null,
        creativeBinding: r.creativeBinding ?? null,
        productTemplateId: r.productTemplateId ?? null,
        publishingEligibility: r.publishingEligibility ?? 'LIVE_READY',
        unverifiedPrintSpecWarnings: r.unverifiedPrintSpecWarnings ?? [],
        adminSpecOverride: r.adminSpecOverride ?? null,
        createdBy: r.createdBy,
        createdAt: toIso(r.createdAt),
        updatedAt: toIso(r.updatedAt),
      });
      if (!res.ok) throw res.error;
      return res.value;
    });

    return {
      items,
      total,
      limit,
      offset,
      hasMore: offset + items.length < total,
    };
  }

  public async findById(id: string): Promise<ProductOffer | null> {
    const [row] = await this.db
      .select()
      .from(productOffersTable)
      .where(eq(productOffersTable.id, id))
      .limit(1);
    if (!row) return null;

    const res = ProductOffer.rehydrate({
      id: row.id,
      title: row.title,
      status: row.status ?? 'DRAFT',
      provider: row.provider,
      catalogUid: row.catalogUid,
      externalFamilyKey: row.externalFamilyKey,
      country: row.country,
      currency: row.currency,
      familyName: row.familyName,
      brand: row.brand ?? null,
      printPlacementLabel: row.printPlacementLabel ?? null,
      fabricSummary: row.fabricSummary ?? null,
      familyAttributes: row.familyAttributes,
      variantAxes: row.variantAxes,
      variants: row.variants,
      pricing: row.pricing ?? null,
      marginSummary: null,
      creativeBinding: row.creativeBinding ?? null,
      productTemplateId: row.productTemplateId ?? null,
      publishingEligibility: row.publishingEligibility ?? 'LIVE_READY',
      unverifiedPrintSpecWarnings: row.unverifiedPrintSpecWarnings ?? [],
      adminSpecOverride: row.adminSpecOverride ?? null,
      createdBy: row.createdBy,
      createdAt: toIso(row.createdAt),
      updatedAt: toIso(row.updatedAt),
    });
    if (!res.ok) throw res.error;
    return res.value;
  }

  public async save(offer: ProductOffer): Promise<void> {
    const dto = offer.toDto();
    await this.db
      .insert(productOffersTable)
      .values({
        id: dto.id,
        title: dto.title,
        status: dto.status,
        provider: dto.provider,
        catalogUid: dto.catalogUid,
        externalFamilyKey: dto.externalFamilyKey,
        country: dto.country,
        currency: dto.currency,
        familyName: dto.familyName,
        brand: dto.brand,
        printPlacementLabel: dto.printPlacementLabel,
        fabricSummary: dto.fabricSummary,
        familyAttributes: dto.familyAttributes,
        variantAxes: dto.variantAxes,
        variants: dto.variants,
        pricing: dto.pricing,
        creativeBinding: dto.creativeBinding,
        productTemplateId: dto.productTemplateId ?? null,
        publishingEligibility: dto.publishingEligibility ?? 'LIVE_READY',
        unverifiedPrintSpecWarnings: [...(dto.unverifiedPrintSpecWarnings ?? [])],
        adminSpecOverride: dto.adminSpecOverride ?? null,
        createdBy: dto.createdBy,
        createdAt: dto.createdAt,
        updatedAt: dto.updatedAt,
      })
      .onConflictDoUpdate({
        target: productOffersTable.id,
        set: {
          title: dto.title,
          status: dto.status,
          variants: dto.variants,
          pricing: dto.pricing,
          creativeBinding: dto.creativeBinding,
          publishingEligibility: dto.publishingEligibility ?? 'LIVE_READY',
          unverifiedPrintSpecWarnings: [...(dto.unverifiedPrintSpecWarnings ?? [])],
          adminSpecOverride: dto.adminSpecOverride ?? null,
          updatedAt: dto.updatedAt,
        },
      });
  }

  public async deleteById(id: string): Promise<boolean> {
    const deleted = await this.db
      .delete(productOffersTable)
      .where(eq(productOffersTable.id, id))
      .returning({ id: productOffersTable.id });
    return deleted.length > 0;
  }
}

export class DrizzleProductBundleRepository implements ProductBundleRepository {
  public constructor(private readonly db: MerchandisingDb) {}

  public async findPage(filter?: ProductBundleFilter): Promise<ProductBundlePage> {
    const limit = Math.min(100, Math.max(1, filter?.limit ?? 24));
    const offset = Math.max(0, filter?.offset ?? 0);

    const conditions: SQL[] = [];
    if (filter?.country) {
      conditions.push(eq(productBundlesTable.country, filter.country.trim().toUpperCase()));
    }
    if (filter?.currency) {
      conditions.push(eq(productBundlesTable.currency, filter.currency.trim().toUpperCase()));
    }
    if (filter?.search?.trim()) {
      const pattern = `%${filter.search.trim()}%`;
      conditions.push(ilike(productBundlesTable.title, pattern));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const [countRow] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(productBundlesTable)
      .where(whereClause);
    const total = countRow?.count ?? 0;

    const bundleRows = await this.db
      .select()
      .from(productBundlesTable)
      .where(whereClause)
      .orderBy(desc(productBundlesTable.updatedAt))
      .limit(limit)
      .offset(offset);

    if (bundleRows.length === 0) {
      return { items: [], total, limit, offset, hasMore: false };
    }

    const bundleIds = bundleRows.map((b) => b.id);
    const itemRows = await this.db
      .select()
      .from(productBundleItemsTable)
      .where(inArray(productBundleItemsTable.bundleId, bundleIds))
      .orderBy(asc(productBundleItemsTable.position));

    const itemsByBundle = new Map<string, ProductBundleItemDto[]>();
    for (const row of itemRows) {
      const list = itemsByBundle.get(row.bundleId) ?? [];
      list.push({
        id: row.id,
        bundleId: row.bundleId,
        position: row.position,
        label: row.label,
        quantity: row.quantity,
        provider: row.provider,
        catalogUid: row.catalogUid,
        externalFamilyKey: row.externalFamilyKey,
        familyName: row.familyName,
        brand: row.brand ?? null,
        printPlacementLabel: row.printPlacementLabel ?? null,
        fabricSummary: row.fabricSummary ?? null,
        familyAttributes: row.familyAttributes,
        variantAxes: row.variantAxes,
        variants: row.variants,
        creativeBinding: row.creativeBinding ?? null,
        productTemplateId: row.productTemplateId ?? null,
        publishingEligibility: row.publishingEligibility ?? 'LIVE_READY',
        unverifiedPrintSpecWarnings: row.unverifiedPrintSpecWarnings ?? [],
        createdAt: toIso(row.createdAt),
        updatedAt: toIso(row.updatedAt),
      });
      itemsByBundle.set(row.bundleId, list);
    }

    const items = bundleRows.map((b) => {
      const res = ProductBundle.rehydrate({
        id: b.id,
        title: b.title,
        status: b.status ?? 'DRAFT',
        country: b.country,
        currency: b.currency,
        items: itemsByBundle.get(b.id) ?? [],
        pricing: b.pricing ?? null,
        marginSummary: null,
        publishingEligibility: b.publishingEligibility ?? 'LIVE_READY',
        unverifiedPrintSpecWarnings: b.unverifiedPrintSpecWarnings ?? [],
        adminSpecOverride: b.adminSpecOverride ?? null,
        createdBy: b.createdBy,
        createdAt: toIso(b.createdAt),
        updatedAt: toIso(b.updatedAt),
      });
      if (!res.ok) throw res.error;
      return res.value;
    });

    return {
      items,
      total,
      limit,
      offset,
      hasMore: offset + items.length < total,
    };
  }

  public async findById(id: string): Promise<ProductBundle | null> {
    const [bundleRow] = await this.db
      .select()
      .from(productBundlesTable)
      .where(eq(productBundlesTable.id, id))
      .limit(1);
    if (!bundleRow) return null;

    const itemRows = await this.db
      .select()
      .from(productBundleItemsTable)
      .where(eq(productBundleItemsTable.bundleId, id))
      .orderBy(asc(productBundleItemsTable.position));

    const res = ProductBundle.rehydrate({
      id: bundleRow.id,
      title: bundleRow.title,
      status: bundleRow.status ?? 'DRAFT',
      country: bundleRow.country,
      currency: bundleRow.currency,
      items: itemRows.map((row) => ({
        id: row.id,
        bundleId: row.bundleId,
        position: row.position,
        label: row.label,
        quantity: row.quantity,
        provider: row.provider,
        catalogUid: row.catalogUid,
        externalFamilyKey: row.externalFamilyKey,
        familyName: row.familyName,
        brand: row.brand ?? null,
        printPlacementLabel: row.printPlacementLabel ?? null,
        fabricSummary: row.fabricSummary ?? null,
        familyAttributes: row.familyAttributes,
        variantAxes: row.variantAxes,
        variants: row.variants,
        creativeBinding: row.creativeBinding ?? null,
        productTemplateId: row.productTemplateId ?? null,
        publishingEligibility: row.publishingEligibility ?? 'LIVE_READY',
        unverifiedPrintSpecWarnings: row.unverifiedPrintSpecWarnings ?? [],
        createdAt: toIso(row.createdAt),
        updatedAt: toIso(row.updatedAt),
      })),
      pricing: bundleRow.pricing ?? null,
      marginSummary: null,
      publishingEligibility: bundleRow.publishingEligibility ?? 'LIVE_READY',
      unverifiedPrintSpecWarnings: bundleRow.unverifiedPrintSpecWarnings ?? [],
      adminSpecOverride: bundleRow.adminSpecOverride ?? null,
      createdBy: bundleRow.createdBy,
      createdAt: toIso(bundleRow.createdAt),
      updatedAt: toIso(bundleRow.updatedAt),
    });
    if (!res.ok) throw res.error;
    return res.value;
  }

  public async save(bundle: ProductBundle): Promise<void> {
    const dto = bundle.toDto();
    await this.db.transaction(async (tx) => {
      await tx
        .insert(productBundlesTable)
        .values({
          id: dto.id,
          title: dto.title,
          status: dto.status,
          country: dto.country,
          currency: dto.currency,
          pricing: dto.pricing,
          publishingEligibility: dto.publishingEligibility ?? 'LIVE_READY',
          unverifiedPrintSpecWarnings: [...(dto.unverifiedPrintSpecWarnings ?? [])],
          adminSpecOverride: dto.adminSpecOverride ?? null,
          createdBy: dto.createdBy,
          createdAt: dto.createdAt,
          updatedAt: dto.updatedAt,
        })
        .onConflictDoUpdate({
          target: productBundlesTable.id,
          set: {
            title: dto.title,
            status: dto.status,
            pricing: dto.pricing,
            publishingEligibility: dto.publishingEligibility ?? 'LIVE_READY',
            unverifiedPrintSpecWarnings: [...(dto.unverifiedPrintSpecWarnings ?? [])],
            adminSpecOverride: dto.adminSpecOverride ?? null,
            updatedAt: dto.updatedAt,
          },
        });

      await tx
        .delete(productBundleItemsTable)
        .where(eq(productBundleItemsTable.bundleId, dto.id));

      if (dto.items.length > 0) {
        await tx.insert(productBundleItemsTable).values(
          dto.items.map((item) => ({
            id: item.id,
            bundleId: dto.id,
            position: item.position,
            label: item.label,
            quantity: item.quantity,
            provider: item.provider,
            catalogUid: item.catalogUid,
            externalFamilyKey: item.externalFamilyKey,
            familyName: item.familyName,
            brand: item.brand,
            printPlacementLabel: item.printPlacementLabel,
            fabricSummary: item.fabricSummary,
            familyAttributes: item.familyAttributes,
            variantAxes: item.variantAxes,
            variants: item.variants,
            creativeBinding: item.creativeBinding,
            productTemplateId: item.productTemplateId ?? null,
            publishingEligibility: item.publishingEligibility ?? 'LIVE_READY',
            unverifiedPrintSpecWarnings: [...(item.unverifiedPrintSpecWarnings ?? [])],
            createdAt: item.createdAt,
            updatedAt: item.updatedAt,
          })),
        );
      }
    });
  }

  public async deleteById(id: string): Promise<boolean> {
    const deleted = await this.db
      .delete(productBundlesTable)
      .where(eq(productBundlesTable.id, id))
      .returning({ id: productBundlesTable.id });
    return deleted.length > 0;
  }
}

function mapTemplateRow(
  row: typeof productTemplatesTable.$inferSelect,
): CilqeProductTemplate {
  const res = CilqeProductTemplate.rehydrate({
    id: row.id,
    title: row.title,
    slug: row.slug ?? null,
    status: row.status,
    wizardStep: row.wizardStep,
    category: row.category,
    provider: row.provider,
    catalogUid: row.catalogUid,
    externalFamilyKey: row.externalFamilyKey,
    familyName: row.familyName,
    brand: row.brand ?? null,
    printPlacementLabel: row.printPlacementLabel ?? null,
    fabricSummary: row.fabricSummary ?? null,
    familyAttributes: row.familyAttributes,
    variantAxes: row.variantAxes,
    variants: row.variants,
    details: row.details,
    sizeGuide: row.sizeGuide,
    printZones: row.printZones,
    studioBlankBaseIds: row.studioBlankBaseIds,
    publishingEligibility: row.publishingEligibility ?? 'LIVE_READY',
    unverifiedPrintSpecWarnings: row.unverifiedPrintSpecWarnings ?? [],
    adminSpecOverride: row.adminSpecOverride ?? null,
    createdBy: row.createdBy,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  });
  if (!res.ok) throw res.error;
  return res.value;
}

export class DrizzleProductTemplateRepository implements ProductTemplateRepository {
  public constructor(private readonly db: MerchandisingDb) {}

  public async findPage(filter?: ProductTemplateFilter): Promise<ProductTemplatePage> {
    const limit = Math.min(100, Math.max(1, filter?.limit ?? 24));
    const offset = Math.max(0, filter?.offset ?? 0);

    const conditions: SQL[] = [];
    if (filter?.status) {
      conditions.push(eq(productTemplatesTable.status, filter.status));
    }
    if (filter?.q?.trim()) {
      const pattern = `%${filter.q.trim()}%`;
      conditions.push(
        or(
          ilike(productTemplatesTable.title, pattern),
          ilike(productTemplatesTable.familyName, pattern),
          ilike(productTemplatesTable.brand, pattern),
        )!,
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const [countRow] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(productTemplatesTable)
      .where(whereClause);
    const total = countRow?.count ?? 0;

    const rows = await this.db
      .select()
      .from(productTemplatesTable)
      .where(whereClause)
      .orderBy(desc(productTemplatesTable.updatedAt))
      .limit(limit)
      .offset(offset);

    return {
      items: rows.map(mapTemplateRow),
      total,
      limit,
      offset,
      hasMore: offset + rows.length < total,
    };
  }

  public async findById(id: string): Promise<CilqeProductTemplate | null> {
    const [row] = await this.db
      .select()
      .from(productTemplatesTable)
      .where(eq(productTemplatesTable.id, id))
      .limit(1);
    return row ? mapTemplateRow(row) : null;
  }

  public async findByIdempotencyKey(
    idempotencyKey: string,
  ): Promise<StoredProductTemplateRecord | null> {
    const [row] = await this.db
      .select()
      .from(productTemplatesTable)
      .where(eq(productTemplatesTable.idempotencyKey, idempotencyKey))
      .limit(1);
    if (!row) return null;
    return {
      template: mapTemplateRow(row),
      idempotencyKey: row.idempotencyKey,
      requestHash: row.requestHash,
    };
  }

  public async save(
    template: CilqeProductTemplate,
    meta?: { idempotencyKey?: string | null; requestHash?: string | null },
  ): Promise<void> {
    const dto = template.toDto();
    await this.db
      .insert(productTemplatesTable)
      .values({
        id: dto.id,
        title: dto.title,
        slug: dto.slug ?? null,
        status: dto.status,
        wizardStep: dto.wizardStep,
        category: dto.category,
        provider: dto.provider,
        catalogUid: dto.catalogUid,
        externalFamilyKey: dto.externalFamilyKey,
        familyName: dto.familyName,
        brand: dto.brand,
        printPlacementLabel: dto.printPlacementLabel,
        fabricSummary: dto.fabricSummary,
        familyAttributes: dto.familyAttributes,
        variantAxes: dto.variantAxes,
        variants: dto.variants,
        details: dto.details,
        sizeGuide: dto.sizeGuide,
        printZones: dto.printZones,
        studioBlankBaseIds: dto.studioBlankBaseIds,
        publishingEligibility: dto.publishingEligibility ?? 'LIVE_READY',
        unverifiedPrintSpecWarnings: [...(dto.unverifiedPrintSpecWarnings ?? [])],
        adminSpecOverride: dto.adminSpecOverride ?? null,
        idempotencyKey: meta?.idempotencyKey ?? null,
        requestHash: meta?.requestHash ?? null,
        createdBy: dto.createdBy,
        createdAt: dto.createdAt,
        updatedAt: dto.updatedAt,
      })
      .onConflictDoUpdate({
        target: productTemplatesTable.id,
        set: {
          title: dto.title,
          slug: dto.slug ?? null,
          status: dto.status,
          wizardStep: dto.wizardStep,
          category: dto.category,
          familyName: dto.familyName,
          brand: dto.brand,
          printPlacementLabel: dto.printPlacementLabel,
          fabricSummary: dto.fabricSummary,
          familyAttributes: dto.familyAttributes,
          variantAxes: dto.variantAxes,
          variants: dto.variants,
          details: dto.details,
          sizeGuide: dto.sizeGuide,
          printZones: dto.printZones,
          studioBlankBaseIds: dto.studioBlankBaseIds,
          publishingEligibility: dto.publishingEligibility ?? 'LIVE_READY',
          unverifiedPrintSpecWarnings: [...(dto.unverifiedPrintSpecWarnings ?? [])],
          adminSpecOverride: dto.adminSpecOverride ?? null,
          updatedAt: dto.updatedAt,
        },
      });
  }

  public async deleteById(id: string): Promise<boolean> {
    const deleted = await this.db
      .delete(productTemplatesTable)
      .where(eq(productTemplatesTable.id, id))
      .returning({ id: productTemplatesTable.id });
    return deleted.length > 0;
  }
}

function mapSampleVerificationRow(
  row: typeof templateSampleVerificationsTable.$inferSelect,
): SampleVerificationRecordDto {
  return {
    id: row.id,
    productTemplateId: row.productTemplateId,
    placement: row.placement,
    sampleOrderRef: row.sampleOrderRef ?? null,
    measuredWidthInches: row.measuredWidthInches,
    measuredHeightInches: row.measuredHeightInches,
    topOffsetInches: row.topOffsetInches ?? null,
    horizontalDriftMm: row.horizontalDriftMm ?? null,
    bleedObservedMm: row.bleedObservedMm ?? null,
    samplePhotoReferenceId: row.samplePhotoReferenceId ?? null,
    notes: row.notes ?? null,
    verifiedBy: row.verifiedBy,
    verifiedAt: toIso(row.verifiedAt),
  };
}

export class DrizzleSampleVerificationRepository implements SampleVerificationRepository {
  public constructor(private readonly db: MerchandisingDb) {}

  public async listByTemplateId(productTemplateId: string): Promise<SampleVerificationRecordDto[]> {
    const rows = await this.db
      .select()
      .from(templateSampleVerificationsTable)
      .where(eq(templateSampleVerificationsTable.productTemplateId, productTemplateId))
      .orderBy(desc(templateSampleVerificationsTable.verifiedAt));
    return rows.map(mapSampleVerificationRow);
  }

  public async findByIdempotencyKey(
    idempotencyKey: string,
  ): Promise<StoredSampleVerificationRecord | null> {
    const [row] = await this.db
      .select()
      .from(templateSampleVerificationsTable)
      .where(eq(templateSampleVerificationsTable.idempotencyKey, idempotencyKey))
      .limit(1);
    if (!row) return null;
    return {
      record: mapSampleVerificationRow(row),
      idempotencyKey: row.idempotencyKey,
      requestHash: row.requestHash,
    };
  }

  public async save(
    record: SampleVerificationRecordDto,
    meta?: { idempotencyKey?: string | null; requestHash?: string | null },
  ): Promise<void> {
    await this.db.insert(templateSampleVerificationsTable).values({
      id: record.id,
      productTemplateId: record.productTemplateId,
      placement: record.placement,
      sampleOrderRef: record.sampleOrderRef ?? null,
      measuredWidthInches: record.measuredWidthInches,
      measuredHeightInches: record.measuredHeightInches,
      topOffsetInches: record.topOffsetInches ?? null,
      horizontalDriftMm: record.horizontalDriftMm ?? null,
      bleedObservedMm: record.bleedObservedMm ?? null,
      samplePhotoReferenceId: record.samplePhotoReferenceId ?? null,
      notes: record.notes ?? null,
      idempotencyKey: meta?.idempotencyKey ?? null,
      requestHash: meta?.requestHash ?? null,
      verifiedBy: record.verifiedBy,
      verifiedAt: record.verifiedAt,
    });
  }
}
