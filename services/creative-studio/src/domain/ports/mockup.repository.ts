import type {
  CreateMockupRenderJobRequest,
  MockupAssetDto,
  MockupRenderItemResultDto,
  MockupRenderJobDto,
  MockupRenderJobStatus,
} from '@cilqe/generated-types';

export interface StoredMockupJobRecord {
  readonly dto: MockupRenderJobDto;
  readonly requestHash: string;
  readonly payload: CreateMockupRenderJobRequest;
}

export interface ListMockupsQuery {
  readonly offerId?: string;
  readonly bundleItemId?: string;
  readonly artworkPackageId?: string;
  readonly jobId?: string;
  readonly latestOnly?: boolean;
}

export interface MockupRepository {
  findJobById(jobId: string): Promise<MockupRenderJobDto | null>;
  findJobByIdempotencyKey(idempotencyKey: string): Promise<StoredMockupJobRecord | null>;
  createJob(job: MockupRenderJobDto, requestHash: string, payload: CreateMockupRenderJobRequest): Promise<void>;
  updateJobState(
    jobId: string,
    status: MockupRenderJobStatus,
    items: readonly MockupRenderItemResultDto[],
  ): Promise<void>;
  saveMockupAsset(asset: MockupAssetDto): Promise<void>;
  findMockupById(id: string): Promise<MockupAssetDto | null>;
  listMockups(query: ListMockupsQuery): Promise<MockupAssetDto[]>;
  deleteMockup(id: string): Promise<boolean>;
}
