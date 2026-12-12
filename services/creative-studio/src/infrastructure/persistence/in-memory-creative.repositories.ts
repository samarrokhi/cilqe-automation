import type {
  ArtworkPackageDto,
  BlankCategory,
  CreateMockupRenderJobRequest,
  MockupAssetDto,
  MockupRenderItemResultDto,
  MockupRenderJobDto,
  MockupRenderJobStatus,
  PaginatedArtworkPackagesResponseDto,
  PrintSpecDocumentDto,
  ProductReferencePhotoDto,
  StudioBlankBaseDto,
  TextilePattern,
} from '@cilqe/generated-types';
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

export class InMemoryArtworkPackageRepository implements ArtworkPackageRepository {
  private readonly byId = new Map<string, StoredArtworkPackageRecord>();
  private readonly byIdem = new Map<string, string>();

  public async findById(id: string): Promise<ArtworkPackageDto | null> {
    const rec = this.byId.get(id);
    return rec ? structuredClone(rec.dto) : null;
  }

  public async findByIdempotencyKey(
    idempotencyKey: string,
  ): Promise<StoredArtworkPackageRecord | null> {
    const id = this.byIdem.get(idempotencyKey);
    if (!id) return null;
    const rec = this.byId.get(id);
    return rec ? structuredClone(rec) : null;
  }

  public async list(
    query: ListArtworkPackagesQuery,
  ): Promise<PaginatedArtworkPackagesResponseDto> {
    let items = [...this.byId.values()].map((r) => r.dto);
    if (query.search?.trim()) {
      const q = query.search.trim().toLowerCase();
      items = items.filter((a) => a.title.toLowerCase().includes(q));
    }
    if (query.profileId?.trim()) {
      const pid = query.profileId.trim();
      items = items.filter((a) => a.compatibleProfileIds.includes(pid));
    }
    items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const total = items.length;
    const sliced = items.slice(query.offset, query.offset + query.limit);
    return {
      items: structuredClone(sliced),
      total,
      limit: query.limit,
      offset: query.offset,
      hasMore: query.offset + sliced.length < total,
    };
  }

  public async save(
    pkg: ArtworkPackageDto,
    meta: { idempotencyKey: string | null; requestHash: string | null },
  ): Promise<void> {
    this.byId.set(pkg.id, {
      dto: structuredClone(pkg),
      idempotencyKey: meta.idempotencyKey,
      requestHash: meta.requestHash,
    });
    if (meta.idempotencyKey) {
      this.byIdem.set(meta.idempotencyKey, pkg.id);
    }
  }

  public async delete(id: string): Promise<boolean> {
    const rec = this.byId.get(id);
    if (!rec) return false;
    if (rec.idempotencyKey) {
      this.byIdem.delete(rec.idempotencyKey);
    }
    return this.byId.delete(id);
  }
}

export class InMemoryMockupRepository implements MockupRepository {
  private readonly jobs = new Map<string, StoredMockupJobRecord>();
  private readonly jobsByIdem = new Map<string, string>();
  private readonly mockups = new Map<string, MockupAssetDto>();

  public async findJobById(jobId: string): Promise<MockupRenderJobDto | null> {
    const rec = this.jobs.get(jobId);
    return rec ? structuredClone(rec.dto) : null;
  }

  public async findJobByIdempotencyKey(
    idempotencyKey: string,
  ): Promise<StoredMockupJobRecord | null> {
    const jobId = this.jobsByIdem.get(idempotencyKey);
    if (!jobId) return null;
    const rec = this.jobs.get(jobId);
    return rec ? structuredClone(rec) : null;
  }

  public async createJob(
    job: MockupRenderJobDto,
    requestHash: string,
    payload: CreateMockupRenderJobRequest,
  ): Promise<void> {
    this.jobs.set(job.jobId, {
      dto: structuredClone(job),
      requestHash,
      payload: structuredClone(payload),
    });
    this.jobsByIdem.set(job.idempotencyKey, job.jobId);
  }

  public async updateJobState(
    jobId: string,
    status: MockupRenderJobStatus,
    items: readonly MockupRenderItemResultDto[],
  ): Promise<void> {
    const rec = this.jobs.get(jobId);
    if (!rec) return;
    this.jobs.set(jobId, {
      ...rec,
      dto: {
        ...rec.dto,
        status,
        items: structuredClone([...items]),
        updatedAt: new Date().toISOString(),
      },
    });
  }

  public async saveMockupAsset(asset: MockupAssetDto): Promise<void> {
    this.mockups.set(asset.id, structuredClone(asset));
  }

  public async findMockupById(id: string): Promise<MockupAssetDto | null> {
    const m = this.mockups.get(id);
    return m ? structuredClone(m) : null;
  }

  public async listMockups(query: ListMockupsQuery): Promise<MockupAssetDto[]> {
    let items = [...this.mockups.values()];
    if (query.offerId) {
      items = items.filter((m) => m.offerId === query.offerId);
    }
    if (query.bundleItemId) {
      items = items.filter((m) => m.bundleItemId === query.bundleItemId);
    }
    if (query.artworkPackageId) {
      items = items.filter((m) => m.artworkPackageId === query.artworkPackageId);
    }
    if (query.jobId) {
      items = items.filter((m) => m.jobId === query.jobId);
    }
    items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return structuredClone(items);
  }

  public async deleteMockup(id: string): Promise<boolean> {
    return this.mockups.delete(id);
  }
}

export class InMemoryStudioBlankBaseRepository implements StudioBlankBaseRepository {
  private readonly byId = new Map<string, StoredStudioBlankBaseRecord>();
  private readonly byIdem = new Map<string, string>();

  public async findById(id: string): Promise<StudioBlankBaseDto | null> {
    const rec = this.byId.get(id);
    return rec ? structuredClone(rec.dto) : null;
  }

  public async findByIdempotencyKey(
    idempotencyKey: string,
  ): Promise<StoredStudioBlankBaseRecord | null> {
    const id = this.byIdem.get(idempotencyKey);
    if (!id) return null;
    const rec = this.byId.get(id);
    return rec ? structuredClone(rec) : null;
  }

  public async list(query: ListStudioBlankBasesQuery = {}): Promise<StudioBlankBaseDto[]> {
    let items = [...this.byId.values()].map((r) => r.dto);
    if (query.activeOnly !== false) {
      items = items.filter((b) => b.isActive !== false);
    }
    if (query.category) {
      const cat: BlankCategory = query.category;
      items = items.filter((b) => b.category === cat);
    }
    if (query.blankFamilyKey) {
      items = items.filter((b) => b.blankFamilyKey === query.blankFamilyKey);
    }
    if (query.view) {
      const targetView = query.view.trim().toLowerCase();
      items = items.filter((b) => b.view.toLowerCase() === targetView);
    }
    if (query.textilePattern) {
      const pattern: TextilePattern = query.textilePattern;
      items = items.filter((b) => b.textilePattern === pattern);
    }
    items.sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
    return structuredClone(items);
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
    this.byId.set(base.id, {
      dto: structuredClone(base),
      contentHash: meta.contentHash,
      idempotencyKey: meta.idempotencyKey,
      requestHash: meta.requestHash,
      createdBy: meta.createdBy,
    });
    if (meta.idempotencyKey) {
      this.byIdem.set(meta.idempotencyKey, base.id);
    }
  }

  public async update(base: StudioBlankBaseDto): Promise<void> {
    const existing = this.byId.get(base.id);
    if (!existing) return;
    this.byId.set(base.id, {
      ...existing,
      dto: structuredClone(base),
    });
  }

  public async delete(id: string): Promise<boolean> {
    const existing = this.byId.get(id);
    if (!existing) return false;
    if (existing.idempotencyKey) {
      this.byIdem.delete(existing.idempotencyKey);
    }
    return this.byId.delete(id);
  }
}

export class InMemoryPrintSpecDocumentRepository implements PrintSpecDocumentRepository {
  private readonly byId = new Map<string, StoredPrintSpecDocumentRecord>();
  private readonly byIdem = new Map<string, string>();

  public async findById(id: string): Promise<PrintSpecDocumentDto | null> {
    const rec = this.byId.get(id);
    return rec ? structuredClone(rec.dto) : null;
  }

  public async findRecordById(id: string): Promise<StoredPrintSpecDocumentRecord | null> {
    const rec = this.byId.get(id);
    return rec ? structuredClone(rec) : null;
  }

  public async list(filter?: { ids?: readonly string[] }): Promise<PrintSpecDocumentDto[]> {
    let items = [...this.byId.values()].map((r) => r.dto);
    if (filter?.ids && filter.ids.length > 0) {
      const idSet = new Set(filter.ids);
      items = items.filter((d) => idSet.has(d.id));
    }
    items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return structuredClone(items);
  }

  public async findByIdempotencyKey(
    idempotencyKey: string,
  ): Promise<StoredPrintSpecDocumentRecord | null> {
    const id = this.byIdem.get(idempotencyKey);
    if (!id) return null;
    const rec = this.byId.get(id);
    return rec ? structuredClone(rec) : null;
  }

  public async save(
    doc: PrintSpecDocumentDto,
    meta: {
      sourceStorageKey: string;
      idempotencyKey: string | null;
      requestHash: string | null;
    },
  ): Promise<void> {
    this.byId.set(doc.id, {
      dto: structuredClone(doc),
      sourceStorageKey: meta.sourceStorageKey,
      idempotencyKey: meta.idempotencyKey,
      requestHash: meta.requestHash,
    });
    if (meta.idempotencyKey) {
      this.byIdem.set(meta.idempotencyKey, doc.id);
    }
  }
}

export class InMemoryProductReferencePhotoRepository implements ProductReferencePhotoRepository {
  private readonly byId = new Map<string, StoredProductReferencePhotoRecord>();
  private readonly byIdem = new Map<string, string>();

  public async list(
    query: ListProductReferencePhotosQuery = {},
  ): Promise<ProductReferencePhotoDto[]> {
    let items = [...this.byId.values()].map((r) => r.dto);
    if (query.blankFamilyKey) {
      items = items.filter((p) => p.blankFamilyKey === query.blankFamilyKey);
    }
    if (query.view) {
      const v = query.view.trim().toLowerCase();
      items = items.filter((p) => p.view.toLowerCase() === v);
    }
    if (query.ids && query.ids.length > 0) {
      const idSet = new Set(query.ids);
      items = items.filter((p) => idSet.has(p.id));
    }
    if (query.colorSlug) {
      const slug = query.colorSlug.trim().toLowerCase();
      items = items.filter((p) => (p.colorSlug ?? '').toLowerCase() === slug);
    }
    if (query.photoRole) {
      items = items.filter((p) => (p.photoRole ?? 'PRODUCT_BASE') === query.photoRole);
    }
    items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return structuredClone(items.map((p) => ({ ...p, photoRole: p.photoRole ?? 'PRODUCT_BASE' })));
  }

  public async findById(id: string): Promise<ProductReferencePhotoDto | null> {
    const rec = this.byId.get(id);
    return rec ? structuredClone(rec.dto) : null;
  }

  public async findByIdempotencyKey(
    idempotencyKey: string,
  ): Promise<StoredProductReferencePhotoRecord | null> {
    const id = this.byIdem.get(idempotencyKey);
    if (!id) return null;
    const rec = this.byId.get(id);
    return rec ? structuredClone(rec) : null;
  }

  public async save(
    photo: ProductReferencePhotoDto,
    meta: {
      idempotencyKey: string | null;
      requestHash: string | null;
    },
  ): Promise<void> {
    this.byId.set(photo.id, {
      dto: structuredClone(photo),
      idempotencyKey: meta.idempotencyKey,
      requestHash: meta.requestHash,
    });
    if (meta.idempotencyKey) {
      this.byIdem.set(meta.idempotencyKey, photo.id);
    }
  }

  public async deleteById(id: string): Promise<boolean> {
    const existing = this.byId.get(id);
    if (!existing) return false;
    if (existing.idempotencyKey) {
      this.byIdem.delete(existing.idempotencyKey);
    }
    return this.byId.delete(id);
  }
}
