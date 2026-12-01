import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type { Role } from '@cilqe/generated-types';
import {
  OperatorIdentity,
  type OperatorIdentityProps,
} from '../../domain/entities/operator-identity.js';
import type { IdentityRepository } from '../../domain/ports/identity.repository.js';
import type { PasswordHasherPort } from '../../domain/ports/password-hasher.port.js';

export interface CreateOperatorUserInput {
  readonly email: string;
  readonly displayName: string;
  readonly password: string;
  readonly roles: readonly Role[];
  readonly slackUserId?: string | null;
  readonly actorId: string;
}

export class CreateOperatorUserUseCase {
  public constructor(
    private readonly repository: IdentityRepository,
    private readonly hasher: PasswordHasherPort,
  ) {}

  public async execute(input: CreateOperatorUserInput): Promise<Result<OperatorIdentityProps>> {
    if (input.password.length < 8) {
      return err(
        new DomainError('INVALID_PASSWORD', 'Password must be at least 8 characters long.'),
      );
    }

    const normalizedEmail = input.email.trim().toLowerCase();
    const existingEmail = await this.repository.findByEmail(normalizedEmail);
    if (existingEmail) {
      return err(
        new DomainError('EMAIL_CONFLICT', `User with email ${normalizedEmail} already exists.`),
      );
    }

    const candidate = OperatorIdentity.create({
      email: input.email,
      displayName: input.displayName,
      roles: input.roles,
      slackUserId: input.slackUserId ?? null,
      actorId: input.actorId,
    });
    if (!candidate.ok) {
      return err(candidate.error);
    }

    if (candidate.value.slackUserId) {
      const existingSlack = await this.repository.findBySlackUserId(candidate.value.slackUserId);
      if (existingSlack) {
        return err(
          new DomainError(
            'SLACK_USER_CONFLICT',
            `slackUserId ${candidate.value.slackUserId} is already linked to another user.`,
          ),
        );
      }
    }

    const passwordHash = await this.hasher.hash(input.password);
    await this.repository.create(candidate.value, passwordHash);

    return ok(candidate.value.toProps());
  }
}
