import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type { IngestionRunDto } from '@cilqe/generated-types';
import type { IngestionRunRepository } from '../../domain/ports/ingestion-run.repository.js';

export class GetIngestionRunUseCase {
  public constructor(private readonly runRepository: IngestionRunRepository) {}

  public async execute(runId: string): Promise<Result<IngestionRunDto>> {
    const found = await this.runRepository.findById(runId);
    if (!found) {
      return err(new DomainError('INGESTION_RUN_NOT_FOUND', `Ingestion run ${runId} not found.`));
    }
    return ok({
      runId: found.runId,
      workflowId: found.workflowId,
      provider: found.provider,
      idempotencyKey: found.idempotencyKey,
      requestedBy: found.requestedBy,
      country: found.country,
      currency: found.currency,
      status: found.status,
      items: [...found.items],
      createdAt: found.createdAt,
      updatedAt: found.updatedAt,
    });
  }
}
