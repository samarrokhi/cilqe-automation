import type {
  ArtworkPackageDto,
  CreateMockupRenderJobRequest,
  MockupAssetDto,
  MockupRenderItemResultDto,
  MockupRenderJobDto,
  MockupRenderJobStatus,
  PaginatedArtworkPackagesResponseDto,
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
    items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return structuredClone(items);
  }

  public async deleteMockup(id: string): Promise<boolean> {
    return this.mockups.delete(id);
  }
}
