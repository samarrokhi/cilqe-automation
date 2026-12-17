import type { SampleVerificationRecordDto } from '@cilqe/generated-types';

export interface StoredSampleVerificationRecord {
  readonly record: SampleVerificationRecordDto;
  readonly idempotencyKey: string | null;
  readonly requestHash: string | null;
}

export interface SampleVerificationRepository {
  listByTemplateId(productTemplateId: string): Promise<SampleVerificationRecordDto[]>;
  findByIdempotencyKey(idempotencyKey: string): Promise<StoredSampleVerificationRecord | null>;
  save(
    record: SampleVerificationRecordDto,
    meta?: {
      idempotencyKey?: string | null;
      requestHash?: string | null;
    },
  ): Promise<void>;
}
