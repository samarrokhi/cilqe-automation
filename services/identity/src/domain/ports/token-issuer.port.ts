import type { OperatorIdentity } from '../entities/operator-identity.js';

export interface InternalTokenResult {
  readonly token: string;
  readonly expiresAt: string;
}

export interface InternalTokenIssuerPort {
  issueInternalToken(user: OperatorIdentity): Promise<InternalTokenResult>;
  getJwks(): Promise<{ keys: Array<Record<string, unknown>> }>;
}
