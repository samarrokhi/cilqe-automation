import type { PrintSpecDocumentDto } from '@cilqe/generated-types';

export interface StoredPrintSpecDocumentRecord {
  readonly dto: PrintSpecDocumentDto;
  readonly sourceStorageKey: string;
  readonly idempotencyKey: string | null;
  readonly requestHash: string | null;
}

export interface PrintSpecDocumentRepository {
  findById(id: string): Promise<PrintSpecDocumentDto | null>;
  findRecordById(id: string): Promise<StoredPrintSpecDocumentRecord | null>;
  list(filter?: { ids?: readonly string[] }): Promise<PrintSpecDocumentDto[]>;
  findByIdempotencyKey(idempotencyKey: string): Promise<StoredPrintSpecDocumentRecord | null>;
  save(
    doc: PrintSpecDocumentDto,
    meta: {
      sourceStorageKey: string;
      idempotencyKey: string | null;
      requestHash: string | null;
    },
  ): Promise<void>;
}
