import type { OperatorIdentityProps } from '../../domain/entities/operator-identity.js';
import type { IdentityRepository } from '../../domain/ports/identity.repository.js';

export class ListOperatorUsersUseCase {
  public constructor(private readonly repository: IdentityRepository) {}

  public async execute(): Promise<OperatorIdentityProps[]> {
    const users = await this.repository.list();
    return users.map((user) => user.toProps());
  }
}
