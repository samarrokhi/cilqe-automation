import { and, eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { OperatorIdentity } from '../../domain/entities/operator-identity.js';
import type {
  CreateSessionInput,
  IdentityRepository,
  SessionRecord,
} from '../../domain/ports/identity.repository.js';
import type { PasswordHasherPort } from '../../domain/ports/password-hasher.port.js';
import * as schema from './schema.js';

export class DrizzleIdentityRepository implements IdentityRepository {
  public constructor(
    private readonly db: NodePgDatabase<typeof schema>,
    private readonly hasher: PasswordHasherPort,
  ) {}

  public async findById(id: string): Promise<OperatorIdentity | null> {
    const rows = await this.db
      .select()
      .from(schema.usersTable)
      .where(eq(schema.usersTable.id, id))
      .limit(1);
    const row = rows[0];
    return row ? this.toEntity(row) : null;
  }

  public async findByEmail(email: string): Promise<OperatorIdentity | null> {
    const normalized = email.trim().toLowerCase();
    const rows = await this.db
      .select()
      .from(schema.usersTable)
      .where(eq(schema.usersTable.email, normalized))
      .limit(1);
    const row = rows[0];
    return row ? this.toEntity(row) : null;
  }

  public async findBySlackUserId(slackUserId: string): Promise<OperatorIdentity | null> {
    const rows = await this.db
      .select()
      .from(schema.usersTable)
      .where(eq(schema.usersTable.slackUserId, slackUserId.trim()))
      .limit(1);
    const row = rows[0];
    return row ? this.toEntity(row) : null;
  }

  public async list(): Promise<OperatorIdentity[]> {
    const rows = await this.db.select().from(schema.usersTable);
    return rows.map((row) => this.toEntity(row));
  }

  public async create(user: OperatorIdentity, passwordHash: string): Promise<void> {
    const props = user.toProps();
    await this.db.transaction(async (tx) => {
      await tx.insert(schema.usersTable).values({
        id: props.id,
        email: props.email,
        emailVerified: true,
        displayName: props.displayName,
        roles: [...props.roles],
        slackUserId: props.slackUserId,
        isActive: props.isActive,
        createdAt: props.createdAt,
        updatedAt: props.updatedAt,
      });

      await tx.insert(schema.accountsTable).values({
        id: globalThis.crypto.randomUUID(),
        userId: props.id,
        accountId: props.email,
        providerId: 'credential',
        password: passwordHash,
        createdAt: props.createdAt,
        updatedAt: props.updatedAt,
      });
    });
  }

  public async save(user: OperatorIdentity): Promise<void> {
    const props = user.toProps();
    await this.db
      .update(schema.usersTable)
      .set({
        displayName: props.displayName,
        roles: [...props.roles],
        slackUserId: props.slackUserId,
        isActive: props.isActive,
        updatedAt: props.updatedAt,
      })
      .where(eq(schema.usersTable.id, props.id));
  }

  public async countAdmins(): Promise<number> {
    const rows = await this.db
      .select({
        count: sql<number>`count(*)::int`,
      })
      .from(schema.usersTable)
      .where(sql`${schema.usersTable.roles} ? 'admin'`);
    return rows[0]?.count ?? 0;
  }

  public async verifyPassword(email: string, password: string): Promise<OperatorIdentity | null> {
    const user = await this.findByEmail(email);
    if (!user) return null;

    const accounts = await this.db
      .select()
      .from(schema.accountsTable)
      .where(
        and(
          eq(schema.accountsTable.userId, user.id),
          eq(schema.accountsTable.providerId, 'credential'),
        ),
      )
      .limit(1);

    const passwordHash = accounts[0]?.password;
    if (!passwordHash) return null;

    const valid = await this.hasher.verify(password, passwordHash);
    return valid ? user : null;
  }

  public async createSession(input: CreateSessionInput): Promise<SessionRecord> {
    const id = globalThis.crypto.randomUUID();
    const now = new Date().toISOString();
    await this.db.insert(schema.sessionsTable).values({
      id,
      token: input.token,
      userId: input.userId,
      expiresAt: input.expiresAt,
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
      createdAt: now,
      updatedAt: now,
    });

    return {
      id,
      token: input.token,
      userId: input.userId,
      expiresAt: input.expiresAt,
      createdAt: now,
      ...(input.ipAddress !== undefined ? { ipAddress: input.ipAddress } : {}),
      ...(input.userAgent !== undefined ? { userAgent: input.userAgent } : {}),
    };
  }

  public async findSessionByToken(
    token: string,
  ): Promise<{ session: SessionRecord; user: OperatorIdentity } | null> {
    const rows = await this.db
      .select()
      .from(schema.sessionsTable)
      .innerJoin(schema.usersTable, eq(schema.sessionsTable.userId, schema.usersTable.id))
      .where(eq(schema.sessionsTable.token, token))
      .limit(1);

    const row = rows[0];
    if (!row) return null;

    const sessionRow = row.sessions;
    const session: SessionRecord = {
      id: sessionRow.id,
      token: sessionRow.token,
      userId: sessionRow.userId,
      expiresAt: sessionRow.expiresAt,
      createdAt: sessionRow.createdAt,
      ...(sessionRow.ipAddress ? { ipAddress: sessionRow.ipAddress } : {}),
      ...(sessionRow.userAgent ? { userAgent: sessionRow.userAgent } : {}),
    };

    return {
      session,
      user: this.toEntity(row.users),
    };
  }

  public async deleteSessionByToken(token: string): Promise<void> {
    await this.db.delete(schema.sessionsTable).where(eq(schema.sessionsTable.token, token));
  }

  public async revokeUserSessions(userId: string): Promise<number> {
    const deleted = await this.db
      .delete(schema.sessionsTable)
      .where(eq(schema.sessionsTable.userId, userId))
      .returning({ id: schema.sessionsTable.id });
    return deleted.length;
  }

  private toEntity(row: typeof schema.usersTable.$inferSelect): OperatorIdentity {
    const res = OperatorIdentity.rehydrate({
      id: row.id,
      email: row.email,
      displayName: row.displayName,
      roles: row.roles,
      slackUserId: row.slackUserId ?? null,
      isActive: row.isActive,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
    if (!res.ok) throw res.error;
    return res.value;
  }
}
