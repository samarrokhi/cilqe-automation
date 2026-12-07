import type { PrintSpecDocumentDto } from '@cilqe/generated-types';
import type { PrintSpecDocumentRepository } from '../../domain/ports/print-spec-document.repository.js';

export class ListPrintSpecsUseCase {
  public constructor(private readonly repository: PrintSpecDocumentRepository) {}

  public async execute(filter?: { ids?: readonly string[] }): Promise<PrintSpecDocumentDto[]> {
    return this.repository.list(filter);
  }
}
