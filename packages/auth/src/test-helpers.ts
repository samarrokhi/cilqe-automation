import { SignJWT, importPKCS8 } from 'jose';
import {
  DEFAULT_JWT_AUDIENCE,
  DEFAULT_JWT_ISSUER,
  type OperatorClaims,
  type Role,
} from './types.js';

/**
 * WARNING: MOCK / TEST-ONLY Ed25519 KEYPAIR.
 * Never use these keys in sandbox or live production deployments.
 * Active strictly when PROVIDER_MODE=mock or inside automated test suites.
 */
export const MOCK_TEST_KEYS = {
  kid: 'cilqe-mock-ed25519-v1',
  privateKeyPem:
    '-----BEGIN PRIVATE KEY-----\nMC4CAQAwBQYDK2VwBCIEIFAoYMM/hfxsSK4F2ig+VJOHoLI0KhMRM71MxCY7ZXIs\n-----END PRIVATE KEY-----\n',
  publicKeyPem:
    '-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAIE1n8H4AepIFnzYg+FUf4ZCrEjlXhCDwfQYZrFNFQIQ=\n-----END PUBLIC KEY-----\n',
  publicJwk: {
    kty: 'OKP' as const,
    crv: 'Ed25519' as const,
    x: 'IE1n8H4AepIFnzYg-FUf4ZCrEjlXhCDwfQYZrFNFQIQ',
    kid: 'cilqe-mock-ed25519-v1',
    alg: 'EdDSA' as const,
    use: 'sig' as const,
  },
} as const;

export interface IssueMockJwtOptions {
  readonly sub?: string;
  readonly email?: string;
  readonly displayName?: string;
  readonly roles?: readonly Role[];
  readonly slackUserId?: string;
  readonly iss?: string;
  readonly aud?: string;
  readonly jti?: string;
  readonly iatSeconds?: number;
  readonly ttlSeconds?: number;
  readonly privateKeyPem?: string;
  readonly kid?: string;
}

export async function issueMockInternalJwt(
  options: IssueMockJwtOptions = {},
): Promise<{ token: string; expiresAt: string; claims: OperatorClaims }> {
  const mode = (process.env.PROVIDER_MODE ?? 'mock').toLowerCase();
  if (process.env.NODE_ENV === 'production' && mode !== 'mock') {
    throw new Error('issueMockInternalJwt cannot be used in production outside PROVIDER_MODE=mock.');
  }

  const now = options.iatSeconds ?? Math.floor(Date.now() / 1000);
  const ttl = options.ttlSeconds ?? 180;
  const exp = now + ttl;
  const sub = options.sub ?? 'usr-mock-operator';
  const email = options.email ?? 'operator@cilqe.local';
  const roles = options.roles ?? (['operator'] as const);
  const iss = options.iss ?? DEFAULT_JWT_ISSUER;
  const aud = options.aud ?? DEFAULT_JWT_AUDIENCE;
  const jti = options.jti ?? globalThis.crypto.randomUUID();

  const privateKey = await importPKCS8(
    options.privateKeyPem ?? MOCK_TEST_KEYS.privateKeyPem,
    'EdDSA',
  );

  const payload: Record<string, unknown> = {
    email,
    roles: [...roles],
    ...(options.displayName !== undefined ? { displayName: options.displayName } : {}),
    ...(options.slackUserId !== undefined ? { slackUserId: options.slackUserId } : {}),
  };

  const token = await new SignJWT(payload)
    .setProtectedHeader({ alg: 'EdDSA', kid: options.kid ?? MOCK_TEST_KEYS.kid, typ: 'JWT' })
    .setIssuer(iss)
    .setAudience(aud)
    .setSubject(sub)
    .setJti(jti)
    .setIssuedAt(now)
    .setExpirationTime(exp)
    .sign(privateKey);

  const claims: OperatorClaims = {
    sub,
    email,
    roles,
    iss,
    aud,
    iat: now,
    exp,
    jti,
    ...(options.displayName !== undefined ? { displayName: options.displayName } : {}),
    ...(options.slackUserId !== undefined ? { slackUserId: options.slackUserId } : {}),
  };

  return {
    token,
    expiresAt: new Date(exp * 1000).toISOString(),
    claims,
  };
}
