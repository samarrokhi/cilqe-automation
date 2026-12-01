import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type { OperatorIdentityProps } from '../../domain/entities/operator-identity.js';
import type { IdentityRepository } from '../../domain/ports/identity.repository.js';

export class GetUserBySlackUseCase {
  public constructor(private readonly repository: IdentityRepository) {}

  public async execute(slackUserId: string): Promise<Result<OperatorIdentityProps>> {
    const trimmed = slackUserId.trim();
    if (trimmed.length === 0) {
      return err(new DomainError('INVALID_SLACK_USER_ID', 'slackUserId cannot be empty.'));
    }

    const user = await this.repository.findBySlackUserId(trimmed);
    if (!user) {
      return err(
        new DomainError('USER_NOT_FOUND', `No operator linked to slackUserId ${trimmed}.`),
      );
    }

    return ok(user.toProps());
  }
}
