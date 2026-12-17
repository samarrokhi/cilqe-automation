import type { PrintSpecSuggestionsResponseDto } from '@cilqe/generated-types';
import {
  rankPrintSpecSuggestions,
  type SuggestPrintSpecsQuery,
} from '../../domain/entities/print-spec-document.js';
import type { PrintSpecDocumentRepository } from '../../domain/ports/print-spec-document.repository.js';

export class SuggestPrintSpecDocumentsUseCase {
  public constructor(private readonly repository: PrintSpecDocumentRepository) {}

  public async execute(query: SuggestPrintSpecsQuery): Promise<PrintSpecSuggestionsResponseDto> {
    const documents = await this.repository.list();
    return {
      items: rankPrintSpecSuggestions(documents, query),
    };
  }
}
