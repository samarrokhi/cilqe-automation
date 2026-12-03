import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type { MockupRenderJobDto } from '@cilqe/generated-types';
import type { MockupRepository } from '../../domain/ports/mockup.repository.js';

export class GetMockupJobUseCase {
  public constructor(private readonly repository: MockupRepository) {}

  public async execute(jobId: string): Promise<Result<MockupRenderJobDto>> {
    const job = await this.repository.findJobById(jobId);
    if (!job) {
      return err(new DomainError('MOCKUP_JOB_NOT_FOUND', `MockupRenderJob ${jobId} not found.`));
    }
    return ok(job);
  }
}
