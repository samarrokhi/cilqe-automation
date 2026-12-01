import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type { Role } from '@cilqe/generated-types';
import type { OperatorIdentityProps } from '../../domain/entities/operator-identity.js';
import type { IdentityRepository } from '../../domain/ports/identity.repository.js';

export interface UpdateOperatorRolesInput {
  readonly userId: string;
  readonly roles: readonly Role[];
  readonly isActive?: boolean;
  readonly actorId: string;
}

export class UpdateOperatorRolesUseCase {
  public constructor(private readonly repository: IdentityRepository) {}

  public async execute(input: UpdateOperatorRolesInput): Promise<Result<OperatorIdentityProps>> {
    const user = await this.repository.findById(input.userId);
    if (!user) {
      return err(new DomainError('USER_NOT_FOUND', `User ${input.userId} not found.`));
    }

    const updated = user.updateRoles(input.roles, input.isActive, input.actorId);
    if (!updated.ok) {
      return err(updated.error);
    }

    await this.repository.save(user);

    if (!user.isActive) {
      await this.repository.revokeUserSessions(user.id);
    }

    return ok(user.toProps());
  }
}
