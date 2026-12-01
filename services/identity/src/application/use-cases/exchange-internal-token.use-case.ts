import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type { IdentityRepository } from '../../domain/ports/identity.repository.js';
import type {
  InternalTokenIssuerPort,
  InternalTokenResult,
} from '../../domain/ports/token-issuer.port.js';

export class ExchangeInternalTokenUseCase {
  public constructor(
    private readonly repository: IdentityRepository,
    private readonly tokenIssuer: InternalTokenIssuerPort,
  ) {}

  public async execute(sessionToken: string | undefined): Promise<Result<InternalTokenResult>> {
    if (!sessionToken || sessionToken.trim().length === 0) {
      return err(new DomainError('UNAUTHORIZED', 'Missing session cookie.'));
    }

    const found = await this.repository.findSessionByToken(sessionToken.trim());
    if (!found) {
      return err(new DomainError('UNAUTHORIZED', 'Invalid or expired session.'));
    }

    if (Date.parse(found.session.expiresAt) <= Date.now()) {
      await this.repository.deleteSessionByToken(found.session.token);
      return err(new DomainError('UNAUTHORIZED', 'Session has expired.'));
    }

    if (!found.user.isActive) {
      await this.repository.revokeUserSessions(found.user.id);
      return err(new DomainError('UNAUTHORIZED', 'User account is inactive.'));
    }

    const issued = await this.tokenIssuer.issueInternalToken(found.user);
    return ok(issued);
  }
}
