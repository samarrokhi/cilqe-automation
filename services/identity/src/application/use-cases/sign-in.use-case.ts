import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type { OperatorIdentityProps } from '../../domain/entities/operator-identity.js';
import type { IdentityRepository, SessionRecord } from '../../domain/ports/identity.repository.js';
import type { SignInRateLimiterPort } from '../../domain/ports/rate-limiter.port.js';

export interface SignInInput {
  readonly email: string;
  readonly password: string;
  readonly ipAddress?: string;
  readonly userAgent?: string;
}

export interface SignInOutput {
  readonly session: SessionRecord;
  readonly user: OperatorIdentityProps;
}

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export class SignInUseCase {
  public constructor(
    private readonly repository: IdentityRepository,
    private readonly rateLimiter: SignInRateLimiterPort,
  ) {}

  public async execute(input: SignInInput): Promise<Result<SignInOutput>> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const ipKey = `ip:${input.ipAddress ?? 'unknown'}`;
    const emailKey = `email:${normalizedEmail || 'empty'}`;

    const ipCheck = this.rateLimiter.consume(ipKey);
    if (!ipCheck.allowed) {
      return err(
        new DomainError('RATE_LIMITED', 'Too many sign-in attempts. Please try again later.', {
          retryAfterSeconds: ipCheck.retryAfterSeconds,
        }),
      );
    }

    const emailCheck = this.rateLimiter.consume(emailKey);
    if (!emailCheck.allowed) {
      return err(
        new DomainError('RATE_LIMITED', 'Too many sign-in attempts. Please try again later.', {
          retryAfterSeconds: emailCheck.retryAfterSeconds,
        }),
      );
    }

    const user = await this.repository.verifyPassword(normalizedEmail, input.password);
    if (!user || !user.isActive) {
      return err(new DomainError('INVALID_CREDENTIALS', 'Invalid email or password.'));
    }

    this.rateLimiter.reset(emailKey);

    const tokenBytes = globalThis.crypto.randomUUID().replace(/-/g, '') +
      globalThis.crypto.randomUUID().replace(/-/g, '');
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();

    const session = await this.repository.createSession({
      token: tokenBytes,
      userId: user.id,
      expiresAt,
      ...(input.ipAddress !== undefined ? { ipAddress: input.ipAddress } : {}),
      ...(input.userAgent !== undefined ? { userAgent: input.userAgent } : {}),
    });

    return ok({
      session,
      user: user.toProps(),
    });
  }
}
