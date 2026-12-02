import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type { RawProductIngestionRunDto } from '@cilqe/generated-types';
import type { RawProductIngestionRunRepository } from '../../domain/ports/raw-product-family.repository.js';
import { toRawProductRunDto } from './start-raw-product-ingestion.use-case.js';

export class GetRawProductRunUseCase {
  public constructor(private readonly runRepository: RawProductIngestionRunRepository) {}

  public async execute(runId: string): Promise<Result<RawProductIngestionRunDto>> {
    const found = await this.runRepository.findById(runId);
    if (!found) {
      return err(
        new DomainError(
          'RAW_PRODUCT_RUN_NOT_FOUND',
          `Raw product ingestion run ${runId} not found.`,
        ),
      );
    }
    return ok(toRawProductRunDto(found));
  }
}
