export interface RateLimitResult {
  readonly allowed: boolean;
  readonly remaining: number;
  readonly retryAfterSeconds: number;
}

export interface SignInRateLimiterPort {
  consume(key: string): RateLimitResult;
  reset(key: string): void;
}
