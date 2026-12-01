import {
  DEFAULT_JWT_AUDIENCE,
  DEFAULT_JWT_ISSUER,
  MAX_INTERNAL_JWT_TTL_SECONDS,
  MOCK_TEST_KEYS,
} from '@cilqe/auth';
import { resolveProviderConfig, type ProviderMode } from '@cilqe/observability';
import { SignJWT, exportJWK, importPKCS8, importSPKI, type CryptoKey } from 'jose';
import type { OperatorIdentity } from '../../../domain/entities/operator-identity.js';
import type {
  InternalTokenIssuerPort,
  InternalTokenResult,
} from '../../../domain/ports/token-issuer.port.js';

export interface EddsaTokenIssuerOptions {
  readonly mode?: ProviderMode;
  readonly privateKeyPem?: string;
  readonly publicKeyPem?: string;
  readonly kid?: string;
  readonly issuer?: string;
  readonly audience?: string;
  readonly ttlSeconds?: number;
}

export class EddsaInternalTokenIssuer implements InternalTokenIssuerPort {
  private readonly privateKeyPem: string;
  private readonly publicKeyPem: string;
  private readonly kid: string;
  private readonly issuer: string;
  private readonly audience: string;
  private readonly ttlSeconds: number;

  private cachedPrivateKey: Promise<CryptoKey> | null = null;
  private cachedPublicJwk: Promise<Record<string, unknown>> | null = null;

  public constructor(options: EddsaTokenIssuerOptions = {}) {
    const mode = options.mode ?? resolveProviderConfig().mode;
    const envPrivate = options.privateKeyPem ?? process.env.INTERNAL_JWT_PRIVATE_KEY;
    const envPublic = options.publicKeyPem ?? process.env.INTERNAL_JWT_PUBLIC_KEY;

    if (mode !== 'mock' && (!envPrivate || !envPublic)) {
      throw new Error(
        `INTERNAL_JWT_PRIVATE_KEY and INTERNAL_JWT_PUBLIC_KEY are required when PROVIDER_MODE=${mode}.`,
      );
    }

    this.privateKeyPem = envPrivate ?? MOCK_TEST_KEYS.privateKeyPem;
    this.publicKeyPem = envPublic ?? MOCK_TEST_KEYS.publicKeyPem;
    this.kid = options.kid ?? process.env.INTERNAL_JWT_KID ?? MOCK_TEST_KEYS.kid;
    this.issuer = options.issuer ?? DEFAULT_JWT_ISSUER;
    this.audience = options.audience ?? DEFAULT_JWT_AUDIENCE;

    const requestedTtl = options.ttlSeconds ?? Number(process.env.INTERNAL_JWT_TTL_SECONDS ?? 180);
    if (!Number.isFinite(requestedTtl) || requestedTtl <= 0) {
      throw new Error('INTERNAL_JWT_TTL_SECONDS must be a positive number.');
    }
    this.ttlSeconds = Math.min(Math.floor(requestedTtl), MAX_INTERNAL_JWT_TTL_SECONDS);
  }

  public async issueInternalToken(user: OperatorIdentity): Promise<InternalTokenResult> {
    const now = Math.floor(Date.now() / 1000);
    const exp = now + this.ttlSeconds;
    const privateKey = await this.getPrivateKey();

    const claimsPayload: Record<string, unknown> = {
      email: user.email,
      displayName: user.displayName,
      roles: [...user.roles],
      ...(user.slackUserId ? { slackUserId: user.slackUserId } : {}),
    };

    const token = await new SignJWT(claimsPayload)
      .setProtectedHeader({ alg: 'EdDSA', kid: this.kid, typ: 'JWT' })
      .setIssuer(this.issuer)
      .setAudience(this.audience)
      .setSubject(user.id)
      .setJti(globalThis.crypto.randomUUID())
      .setIssuedAt(now)
      .setExpirationTime(exp)
      .sign(privateKey);

    return {
      token,
      expiresAt: new Date(exp * 1000).toISOString(),
    };
  }

  public async getJwks(): Promise<{ keys: Array<Record<string, unknown>> }> {
    const jwk = await this.getPublicJwk();
    return { keys: [jwk] };
  }

  private getPrivateKey(): Promise<CryptoKey> {
    if (!this.cachedPrivateKey) {
      this.cachedPrivateKey = importPKCS8(this.privateKeyPem, 'EdDSA');
    }
    return this.cachedPrivateKey;
  }

  private getPublicJwk(): Promise<Record<string, unknown>> {
    if (!this.cachedPublicJwk) {
      this.cachedPublicJwk = importSPKI(this.publicKeyPem, 'EdDSA').then(async (key) => {
        const jwk = await exportJWK(key);
        return {
          ...jwk,
          kid: this.kid,
          alg: 'EdDSA',
          use: 'sig',
        };
      });
    }
    return this.cachedPublicJwk;
  }
}
