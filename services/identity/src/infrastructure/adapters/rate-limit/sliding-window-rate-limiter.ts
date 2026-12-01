import type {
  RateLimitResult,
  SignInRateLimiterPort,
} from '../../../domain/ports/rate-limiter.port.js';

export interface SlidingWindowOptions {
  readonly windowMs?: number;
  readonly maxAttempts?: number;
}

export class SlidingWindowRateLimiter implements SignInRateLimiterPort {
  private readonly windowMs: number;
  private readonly maxAttempts: number;
  private readonly attempts = new Map<string, number[]>();

  public constructor(options: SlidingWindowOptions = {}) {
    this.windowMs = options.windowMs ?? 60_000;
    this.maxAttempts = options.maxAttempts ?? 10;
  }

  public consume(key: string): RateLimitResult {
    const now = Date.now();
    const cutoff = now - this.windowMs;
    const existing = (this.attempts.get(key) ?? []).filter((ts) => ts > cutoff);

    if (existing.length >= this.maxAttempts) {
      const oldest = existing[0] ?? now;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      this.attempts.set(key, existing);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds,
      };
    }

    existing.push(now);
    this.attempts.set(key, existing);
    return {
      allowed: true,
      remaining: Math.max(0, this.maxAttempts - existing.length),
      retryAfterSeconds: 0,
    };
  }

  public reset(key: string): void {
    this.attempts.delete(key);
  }
}
