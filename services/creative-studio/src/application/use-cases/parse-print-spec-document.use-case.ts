import {
  DomainError,
  computeCanonicalSha256,
  err,
  ok,
  type Result,
} from '@cilqe/domain-primitives';
import type {
  BlankCategory,
  PrintPlacement,
  PrintSpecDocumentDto,
} from '@cilqe/generated-types';
import { MAX_PRINT_SPEC_BYTES } from '../../domain/entities/print-spec-document.js';
import type { ObjectStoragePort } from '../../domain/ports/object-storage.port.js';
import type { PrintSpecDocumentRepository } from '../../domain/ports/print-spec-document.repository.js';
import type { PrintSpecExtractorPort } from '../../domain/ports/print-spec-extractor.port.js';

export interface ParsePrintSpecDocumentInput {
  readonly fileBytes: Uint8Array;
  readonly filename: string;
  readonly declaredMimeType?: string;
  readonly category?: BlankCategory;
  readonly placementHint?: PrintPlacement;
  readonly manufacturer?: string;
  readonly manufacturerSku?: string;
  readonly catalogUid?: string;
  readonly blankFamilyKey?: string;
  readonly idempotencyKey?: string;
  readonly createdBy: string;
}

export interface ParsePrintSpecDocumentOutput {
  readonly document: PrintSpecDocumentDto;
  readonly replayed: boolean;
}

export class ParsePrintSpecDocumentUseCase {
  public constructor(
    private readonly repository: PrintSpecDocumentRepository,
    private readonly extractor: PrintSpecExtractorPort,
    private readonly objectStorage: ObjectStoragePort,
  ) {}

  public async execute(
    input: ParsePrintSpecDocumentInput,
  ): Promise<Result<ParsePrintSpecDocumentOutput>> {
    if (input.fileBytes.byteLength === 0) {
      return err(
        new DomainError('INVALID_PRINT_SPEC', 'Uploaded print-spec file is empty.'),
      );
    }
    if (input.fileBytes.byteLength > MAX_PRINT_SPEC_BYTES) {
      return err(
        new DomainError(
          'INVALID_PRINT_SPEC',
          `Print-spec file exceeds ${MAX_PRINT_SPEC_BYTES / (1024 * 1024)} MB limit.`,
        ),
      );
    }

    let extracted;
    try {
      extracted = await this.extractor.parsePrintSpec({
        bytes: input.fileBytes,
        filename: input.filename,
        ...(input.declaredMimeType !== undefined
          ? { declaredMimeType: input.declaredMimeType }
          : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.placementHint !== undefined
          ? { placementHint: input.placementHint }
          : {}),
      });
    } catch (cause) {
      if (cause instanceof DomainError) {
        return err(cause);
      }
      return err(
        new DomainError(
          'INVALID_PRINT_SPEC',
          cause instanceof Error
            ? cause.message
            : 'Unable to parse print-spec document. Upload an unencrypted PDF or PNG/JPEG/WebP guide.',
        ),
      );
    }

    const manufacturer = input.manufacturer?.trim() || null;
    const manufacturerSku = input.manufacturerSku?.trim() || null;
    const catalogUid = input.catalogUid?.trim() || null;
    const blankFamilyKey = input.blankFamilyKey?.trim() || null;

    const requestHash = computeCanonicalSha256({
      contentHash: extracted.contentHash,
      category: input.category ?? null,
      placementHint: input.placementHint ?? null,
      manufacturer,
      manufacturerSku,
      catalogUid,
      blankFamilyKey,
    });

    const idempotencyKey = input.idempotencyKey?.trim() || null;
    if (idempotencyKey) {
      const existing = await this.repository.findByIdempotencyKey(idempotencyKey);
      if (existing) {
        if (existing.requestHash !== requestHash) {
          return err(
            new DomainError(
              'IDEMPOTENCY_KEY_CONFLICT',
              'Idempotency-Key already used for a different print-spec payload.',
            ),
          );
        }
        return ok({ document: existing.dto, replayed: true });
      }
    }

    const id = globalThis.crypto.randomUUID();
    const prefix = `print-specs/${extracted.contentHash}`;
    const sourceStorageKey = `${prefix}/source.${extracted.sourceExtension}`;
    const previewStorageKey = `${prefix}/preview.png`;

    await Promise.all([
      this.objectStorage.putObjectIfAbsent({
        key: sourceStorageKey,
        body: input.fileBytes,
        contentType: extracted.sourceMimeType,
      }),
      this.objectStorage.putObjectIfAbsent({
        key: previewStorageKey,
        body: extracted.previewPngBytes,
        contentType: 'image/png',
      }),
    ]);

    const document: PrintSpecDocumentDto = {
      id,
      contentHash: extracted.contentHash,
      sourceFilename: input.filename.trim() || `spec.${extracted.sourceExtension}`,
      sourceMimeType: extracted.sourceMimeType,
      pageCount: extracted.pageCount,
      previewStorageKey,
      previewUrl: `/v1/print-specs/${id}/preview`,
      detectedAreas: extracted.detectedAreas,
      confidence: extracted.confidence,
      parserNotes: extracted.parserNotes,
      category: input.category ?? null,
      manufacturer,
      manufacturerSku,
      catalogUid,
      blankFamilyKey,
      createdBy: input.createdBy.trim() || 'unknown',
      createdAt: new Date().toISOString(),
    };

    await this.repository.save(document, {
      sourceStorageKey,
      idempotencyKey,
      requestHash,
    });

    return ok({ document, replayed: false });
  }
}
