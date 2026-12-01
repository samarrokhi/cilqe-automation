import { ok, type Result } from '@cilqe/domain-primitives';
import {
  OperatorIdentity,
  type OperatorIdentityProps,
} from '../../domain/entities/operator-identity.js';
import type { IdentityRepository } from '../../domain/ports/identity.repository.js';
import type { PasswordHasherPort } from '../../domain/ports/password-hasher.port.js';

export interface BootstrapAdminInput {
  readonly email?: string;
  readonly password?: string;
  readonly displayName?: string;
}

export class BootstrapAdminUseCase {
  public constructor(
    private readonly repository: IdentityRepository,
    private readonly hasher: PasswordHasherPort,
  ) {}

  public async execute(input: BootstrapAdminInput): Promise<Result<OperatorIdentityProps | null>> {
    if (!input.email || !input.password) {
      return ok(null);
    }

    const existingAdmins = await this.repository.countAdmins();
    if (existingAdmins > 0) {
      return ok(null);
    }

    const existingByEmail = await this.repository.findByEmail(input.email.trim().toLowerCase());
    if (existingByEmail) {
      return ok(null);
    }

    const created = OperatorIdentity.create({
      email: input.email,
      displayName: input.displayName ?? 'Bootstrap Admin',
      roles: ['admin'],
      actorId: 'bootstrap',
    });
    if (!created.ok) {
      return created;
    }

    const passwordHash = await this.hasher.hash(input.password);
    await this.repository.create(created.value, passwordHash);
    return ok(created.value.toProps());
  }
}
