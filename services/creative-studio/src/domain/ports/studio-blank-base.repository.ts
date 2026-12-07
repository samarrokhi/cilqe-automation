import type {
  BlankCategory,
  StudioBlankBaseDto,
  TextilePattern,
} from '@cilqe/generated-types';

export interface ListStudioBlankBasesQuery {
  readonly category?: BlankCategory;
  readonly blankFamilyKey?: string;
  readonly view?: string;
  readonly textilePattern?: TextilePattern;
  readonly activeOnly?: boolean;
}

export interface StoredStudioBlankBaseRecord {
  readonly dto: StudioBlankBaseDto;
  readonly contentHash: string;
  readonly idempotencyKey: string | null;
  readonly requestHash: string | null;
  readonly createdBy: string;
}

export interface StudioBlankBaseRepository {
  findById(id: string): Promise<StudioBlankBaseDto | null>;
  findByIdempotencyKey(idempotencyKey: string): Promise<StoredStudioBlankBaseRecord | null>;
  list(query?: ListStudioBlankBasesQuery): Promise<StudioBlankBaseDto[]>;
  save(
    base: StudioBlankBaseDto,
    meta: {
      contentHash: string;
      idempotencyKey: string | null;
      requestHash: string | null;
      createdBy: string;
    },
  ): Promise<void>;
  update(base: StudioBlankBaseDto): Promise<void>;
  delete(id: string): Promise<boolean>;
}
