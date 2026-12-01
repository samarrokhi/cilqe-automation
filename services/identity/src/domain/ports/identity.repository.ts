import type { OperatorIdentity } from '../entities/operator-identity.js';

export interface SessionRecord {
  readonly id: string;
  readonly token: string;
  readonly userId: string;
  readonly expiresAt: string;
  readonly createdAt: string;
  readonly ipAddress?: string;
  readonly userAgent?: string;
}

export interface CreateSessionInput {
  readonly token: string;
  readonly userId: string;
  readonly expiresAt: string;
  readonly ipAddress?: string;
  readonly userAgent?: string;
}

export interface IdentityRepository {
  findById(id: string): Promise<OperatorIdentity | null>;
  findByEmail(email: string): Promise<OperatorIdentity | null>;
  findBySlackUserId(slackUserId: string): Promise<OperatorIdentity | null>;
  list(): Promise<OperatorIdentity[]>;
  create(user: OperatorIdentity, passwordHash: string): Promise<void>;
  save(user: OperatorIdentity): Promise<void>;
  countAdmins(): Promise<number>;
  verifyPassword(email: string, password: string): Promise<OperatorIdentity | null>;
  createSession(input: CreateSessionInput): Promise<SessionRecord>;
  findSessionByToken(
    token: string,
  ): Promise<{ session: SessionRecord; user: OperatorIdentity } | null>;
  deleteSessionByToken(token: string): Promise<void>;
  revokeUserSessions(userId: string): Promise<number>;
}
