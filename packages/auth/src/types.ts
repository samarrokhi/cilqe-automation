import type { Role } from '@cilqe/generated-types';

export type { Role };

export const VALID_ROLES = ['admin', 'operator', 'viewer'] as const satisfies readonly Role[];

export const DEFAULT_JWT_ISSUER = 'cilqe-identity';
export const DEFAULT_JWT_AUDIENCE = 'cilqe-internal';
export const MAX_INTERNAL_JWT_TTL_SECONDS = 300;

export interface OperatorClaims {
  readonly sub: string;
  readonly email: string;
  readonly displayName?: string;
  readonly roles: readonly Role[];
  readonly slackUserId?: string;
  readonly iss: string;
  readonly aud: string;
  readonly iat: number;
  readonly exp: number;
  readonly jti: string;
}

export type AuthErrorCode = 'UNAUTHORIZED' | 'FORBIDDEN';

export class AuthError extends Error {
  public readonly code: AuthErrorCode;
  public readonly statusCode: 401 | 403;

  public constructor(code: AuthErrorCode, message: string) {
    super(message);
    this.name = 'AuthError';
    this.code = code;
    this.statusCode = code === 'UNAUTHORIZED' ? 401 : 403;
  }
}

export function isValidRole(value: unknown): value is Role {
  return typeof value === 'string' && (VALID_ROLES as readonly string[]).includes(value);
}
