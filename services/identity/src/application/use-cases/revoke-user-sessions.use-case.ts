import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type { IdentityRepository } from '../../domain/ports/identity.repository.js';

export interface RevokeUserSessionsOutput {
  readonly userId: string;
  readonly revokedCount: number;
}

export class RevokeUserSessionsUseCase {
  public constructor(private readonly repository: IdentityRepository) {}

  public async execute(userId: string): Promise<Result<RevokeUserSessionsOutput>> {
    const user = await this.repository.findById(userId);
    if (!user) {
      return err(new DomainError('USER_NOT_FOUND', `User ${userId} not found.`));
    }

    const revokedCount = await this.repository.revokeUserSessions(user.id);
    return ok({ userId: user.id, revokedCount });
  }
}
