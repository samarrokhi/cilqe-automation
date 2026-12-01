import { OperatorIdentity } from '../../domain/entities/operator-identity.js';
import type {
  CreateSessionInput,
  IdentityRepository,
  SessionRecord,
} from '../../domain/ports/identity.repository.js';
import type { PasswordHasherPort } from '../../domain/ports/password-hasher.port.js';

export const MOCK_ACCOUNT_SEEDS = [
  {
    id: 'usr-mock-admin',
    email: 'admin@cilqe.local',
    password: 'cilqe-admin-dev',
    displayName: 'Cilqe Admin',
    roles: ['admin'] as const,
    slackUserId: null,
  },
  {
    id: 'usr-mock-operator',
    email: 'operator@cilqe.local',
    password: 'cilqe-operator-dev',
    displayName: 'Cilqe Operator',
    roles: ['operator'] as const,
    slackUserId: 'U_MOCK_OPERATOR',
  },
  {
    id: 'usr-mock-viewer',
    email: 'viewer@cilqe.local',
    password: 'cilqe-viewer-dev',
    displayName: 'Cilqe Viewer',
    roles: ['viewer'] as const,
    slackUserId: null,
  },
] as const;

export class InMemoryIdentityRepository implements IdentityRepository {
  private readonly usersById = new Map<string, OperatorIdentity>();
  private readonly passwordHashesByUserId = new Map<string, string>();
  private readonly sessionsByToken = new Map<string, SessionRecord>();

  public constructor(private readonly hasher: PasswordHasherPort) {}

  public async seedMockAccounts(): Promise<void> {
    for (const seed of MOCK_ACCOUNT_SEEDS) {
      const existing = await this.findByEmail(seed.email);
      if (existing) continue;

      const created = OperatorIdentity.create({
        id: seed.id,
        email: seed.email,
        displayName: seed.displayName,
        roles: [...seed.roles],
        slackUserId: seed.slackUserId,
        actorId: 'mock-seed',
      });
      if (!created.ok) {
        throw created.error;
      }
      const passwordHash = await this.hasher.hash(seed.password);
      await this.create(created.value, passwordHash);
    }
  }

  public async findById(id: string): Promise<OperatorIdentity | null> {
    const found = this.usersById.get(id);
    return found ? this.clone(found) : null;
  }

  public async findByEmail(email: string): Promise<OperatorIdentity | null> {
    const normalized = email.trim().toLowerCase();
    for (const user of this.usersById.values()) {
      if (user.email === normalized) {
        return this.clone(user);
      }
    }
    return null;
  }

  public async findBySlackUserId(slackUserId: string): Promise<OperatorIdentity | null> {
    const trimmed = slackUserId.trim();
    for (const user of this.usersById.values()) {
      if (user.slackUserId === trimmed) {
        return this.clone(user);
      }
    }
    return null;
  }

  public async list(): Promise<OperatorIdentity[]> {
    return [...this.usersById.values()].map((u) => this.clone(u));
  }

  public async create(user: OperatorIdentity, passwordHash: string): Promise<void> {
    this.usersById.set(user.id, this.clone(user));
    this.passwordHashesByUserId.set(user.id, passwordHash);
  }

  public async save(user: OperatorIdentity): Promise<void> {
    this.usersById.set(user.id, this.clone(user));
  }

  public async countAdmins(): Promise<number> {
    let count = 0;
    for (const user of this.usersById.values()) {
      if (user.roles.includes('admin')) {
        count += 1;
      }
    }
    return count;
  }

  public async verifyPassword(email: string, password: string): Promise<OperatorIdentity | null> {
    const user = await this.findByEmail(email);
    if (!user) return null;
    const storedHash = this.passwordHashesByUserId.get(user.id);
    if (!storedHash) return null;
    const valid = await this.hasher.verify(password, storedHash);
    return valid ? user : null;
  }

  public async createSession(input: CreateSessionInput): Promise<SessionRecord> {
    const record: SessionRecord = {
      id: globalThis.crypto.randomUUID(),
      token: input.token,
      userId: input.userId,
      expiresAt: input.expiresAt,
      createdAt: new Date().toISOString(),
      ...(input.ipAddress !== undefined ? { ipAddress: input.ipAddress } : {}),
      ...(input.userAgent !== undefined ? { userAgent: input.userAgent } : {}),
    };
    this.sessionsByToken.set(record.token, record);
    return record;
  }

  public async findSessionByToken(
    token: string,
  ): Promise<{ session: SessionRecord; user: OperatorIdentity } | null> {
    const session = this.sessionsByToken.get(token);
    if (!session) return null;
    const user = await this.findById(session.userId);
    if (!user) return null;
    return { session, user };
  }

  public async deleteSessionByToken(token: string): Promise<void> {
    this.sessionsByToken.delete(token);
  }

  public async revokeUserSessions(userId: string): Promise<number> {
    let removed = 0;
    for (const [token, session] of this.sessionsByToken.entries()) {
      if (session.userId === userId) {
        this.sessionsByToken.delete(token);
        removed += 1;
      }
    }
    return removed;
  }

  private clone(user: OperatorIdentity): OperatorIdentity {
    const res = OperatorIdentity.rehydrate(user.toProps());
    if (!res.ok) throw res.error;
    return res.value;
  }
}
