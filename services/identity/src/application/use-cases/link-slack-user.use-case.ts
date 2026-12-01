import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type { OperatorIdentityProps } from '../../domain/entities/operator-identity.js';
import type { IdentityRepository } from '../../domain/ports/identity.repository.js';

export interface LinkSlackUserInput {
  readonly userId: string;
  readonly slackUserId: string | null;
}

export class LinkSlackUserUseCase {
  public constructor(private readonly repository: IdentityRepository) {}

  public async execute(input: LinkSlackUserInput): Promise<Result<OperatorIdentityProps>> {
    const user = await this.repository.findById(input.userId);
    if (!user) {
      return err(new DomainError('USER_NOT_FOUND', `User ${input.userId} not found.`));
    }

    const trimmedSlack = input.slackUserId === null ? null : input.slackUserId.trim();
    if (trimmedSlack !== null && trimmedSlack.length > 0) {
      const claimedBy = await this.repository.findBySlackUserId(trimmedSlack);
      if (claimedBy && claimedBy.id !== user.id) {
        return err(
          new DomainError(
            'SLACK_USER_CONFLICT',
            `slackUserId ${trimmedSlack} is already linked to another operator.`,
          ),
        );
      }
    }

    const linked = user.linkSlackUser(trimmedSlack);
    if (!linked.ok) {
      return err(linked.error);
    }

    await this.repository.save(user);
    return ok(user.toProps());
  }
}
