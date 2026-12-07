import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type { PrintSpecDocumentDto } from '@cilqe/generated-types';
import type { ObjectStoragePort } from '../../domain/ports/object-storage.port.js';
import type { PrintSpecDocumentRepository } from '../../domain/ports/print-spec-document.repository.js';

export class GetPrintSpecDocumentUseCase {
  public constructor(
    private readonly repository: PrintSpecDocumentRepository,
    private readonly objectStorage: ObjectStoragePort,
  ) {}

  public async execute(id: string): Promise<Result<PrintSpecDocumentDto>> {
    const doc = await this.repository.findById(id);
    if (!doc) {
      return err(
        new DomainError('PRINT_SPEC_NOT_FOUND', `PrintSpecDocument ${id} was not found.`),
      );
    }
    return ok(doc);
  }

  public async getPreviewBytes(id: string): Promise<
    Result<{
      readonly bytes: Uint8Array;
      readonly contentType: 'image/png';
      readonly etag: string;
    }>
  > {
    const doc = await this.repository.findById(id);
    if (!doc) {
      return err(
        new DomainError('PRINT_SPEC_NOT_FOUND', `PrintSpecDocument ${id} was not found.`),
      );
    }

    const stored = await this.objectStorage.getObject(doc.previewStorageKey);
    if (!stored) {
      return err(
        new DomainError(
          'PRINT_SPEC_NOT_FOUND',
          `Preview image for PrintSpecDocument ${id} was not found in storage.`,
        ),
      );
    }

    return ok({
      bytes: stored.body,
      contentType: 'image/png',
      etag: `"${doc.contentHash}"`,
    });
  }
}
