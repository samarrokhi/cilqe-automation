import { createRemoteJWKSet, importSPKI, jwtVerify, type CryptoKey } from 'jose';
import { MOCK_TEST_KEYS } from './test-helpers.js';
import {
  AuthError,
  DEFAULT_JWT_AUDIENCE,
  DEFAULT_JWT_ISSUER,
  MAX_INTERNAL_JWT_TTL_SECONDS,
  isValidRole,
  type OperatorClaims,
  type Role,
} from './types.js';

export interface VerifyInternalJwtOptions {
  readonly publicKeyPem?: string;
  readonly publicKey?: CryptoKey | Uint8Array;
  readonly jwksUrl?: string;
  readonly issuer?: string;
  readonly audience?: string;
  readonly allowMockKey?: boolean;
}

const jwksCache = new Map<string, ReturnType<typeof createRemoteJWKSet>>();
const spkiCache = new Map<string, Promise<CryptoKey>>();

function getRemoteJwks(jwksUrl: string): ReturnType<typeof createRemoteJWKSet> {
  let cached = jwksCache.get(jwksUrl);
  if (!cached) {
    cached = createRemoteJWKSet(new URL(jwksUrl));
    jwksCache.set(jwksUrl, cached);
  }
  return cached;
}

function getImportedSpki(pem: string): Promise<CryptoKey> {
  let cached = spkiCache.get(pem);
  if (!cached) {
    cached = importSPKI(pem, 'EdDSA');
    spkiCache.set(pem, cached);
  }
  return cached;
}

export async function verifyInternalJwt(
  token: string,
  options: VerifyInternalJwtOptions = {},
): Promise<OperatorClaims> {
  const trimmed = token.trim();
  if (trimmed.length === 0) {
    throw new AuthError('UNAUTHORIZED', 'Missing bearer token.');
  }

  const issuer = options.issuer ?? DEFAULT_JWT_ISSUER;
  const audience = options.audience ?? DEFAULT_JWT_AUDIENCE;

  let verificationKey: CryptoKey | Uint8Array | ReturnType<typeof createRemoteJWKSet>;
  if (options.publicKey) {
    verificationKey = options.publicKey;
  } else if (options.publicKeyPem) {
    verificationKey = await getImportedSpki(options.publicKeyPem);
  } else if (options.jwksUrl) {
    verificationKey = getRemoteJwks(options.jwksUrl);
  } else if (options.allowMockKey) {
    verificationKey = await getImportedSpki(MOCK_TEST_KEYS.publicKeyPem);
  } else {
    throw new AuthError(
      'UNAUTHORIZED',
      'No public key or JWKS URL configured for internal JWT verification.',
    );
  }

  let payload: Record<string, unknown>;
  try {
    const verified = await jwtVerify(trimmed, verificationKey as CryptoKey, {
      algorithms: ['EdDSA'],
      issuer,
      audience,
    });
    payload = verified.payload as Record<string, unknown>;
  } catch (err) {
    if (err instanceof AuthError) throw err;
    throw new AuthError('UNAUTHORIZED', 'Invalid or expired internal JWT.');
  }

  const sub = typeof payload.sub === 'string' ? payload.sub.trim() : '';
  const email = typeof payload.email === 'string' ? payload.email.trim() : '';
  const jti = typeof payload.jti === 'string' ? payload.jti.trim() : '';
  const iat = payload.iat;
  const exp = payload.exp;

  if (!sub || !email || !jti || typeof iat !== 'number' || typeof exp !== 'number') {
    throw new AuthError('UNAUTHORIZED', 'Internal JWT is missing required identity claims.');
  }

  if (exp <= iat || exp - iat > MAX_INTERNAL_JWT_TTL_SECONDS) {
    throw new AuthError(
      'UNAUTHORIZED',
      `Internal JWT TTL exceeds maximum allowed ${MAX_INTERNAL_JWT_TTL_SECONDS}s.`,
    );
  }

  const rawRoles = payload.roles;
  if (!Array.isArray(rawRoles) || rawRoles.length === 0 || !rawRoles.every(isValidRole)) {
    throw new AuthError('UNAUTHORIZED', 'Internal JWT contains invalid or empty roles.');
  }

  const displayName =
    typeof payload.displayName === 'string' && payload.displayName.trim().length > 0
      ? payload.displayName.trim()
      : undefined;
  const slackUserId =
    typeof payload.slackUserId === 'string' && payload.slackUserId.trim().length > 0
      ? payload.slackUserId.trim()
      : undefined;

  return {
    sub,
    email,
    roles: rawRoles as readonly Role[],
    iss: issuer,
    aud: audience,
    iat,
    exp,
    jti,
    ...(displayName !== undefined ? { displayName } : {}),
    ...(slackUserId !== undefined ? { slackUserId } : {}),
  };
}

export function hasAnyRole(claims: OperatorClaims, allowedRoles: readonly Role[]): boolean {
  if (allowedRoles.length === 0) return true;
  return claims.roles.some((role) => allowedRoles.includes(role));
}

export function requireRoles(claims: OperatorClaims, allowedRoles: readonly Role[]): void {
  if (!hasAnyRole(claims, allowedRoles)) {
    throw new AuthError(
      'FORBIDDEN',
      `Insufficient role. Required one of: ${allowedRoles.join(', ')}.`,
    );
  }
}
