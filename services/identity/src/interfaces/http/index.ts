import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLogger, resolveProviderConfig } from '@cilqe/observability';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { BootstrapAdminUseCase } from '../../application/use-cases/bootstrap-admin.use-case.js';
import { OperatorIdentity } from '../../domain/entities/operator-identity.js';
import type { IdentityRepository } from '../../domain/ports/identity.repository.js';
import {
  createBetterAuthInstance,
  type BetterAuthInstance,
} from '../../infrastructure/adapters/better-auth/better-auth.adapter.js';
import { EddsaInternalTokenIssuer } from '../../infrastructure/adapters/jwt/eddsa-token-issuer.js';
import { DrizzleIdentityRepository } from '../../infrastructure/persistence/drizzle-identity.repository.js';
import {
  InMemoryIdentityRepository,
  MOCK_ACCOUNT_SEEDS,
} from '../../infrastructure/persistence/in-memory-identity.repository.js';
import { ScryptPasswordHasher } from '../../infrastructure/persistence/password-hash.js';
import * as schema from '../../infrastructure/persistence/schema.js';
import { buildIdentityServer } from './server.js';

const logger = createLogger('identity');
const providerConfig = resolveProviderConfig();
const port = Number(process.env.PORT ?? 3002);
const host = process.env.HOST ?? '0.0.0.0';
const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function seedMockUsersIntoRepository(
  repository: IdentityRepository,
  passwordHasher: ScryptPasswordHasher,
): Promise<void> {
  for (const seed of MOCK_ACCOUNT_SEEDS) {
    const existing = await repository.findByEmail(seed.email);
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
    const passwordHash = await passwordHasher.hash(seed.password);
    await repository.create(created.value, passwordHash);
  }
}

async function start(): Promise<void> {
  const passwordHasher = new ScryptPasswordHasher();
  const tokenIssuer = new EddsaInternalTokenIssuer({ mode: providerConfig.mode });

  let repository: IdentityRepository;
  let betterAuth: BetterAuthInstance | undefined;

  if (process.env.DATABASE_URL) {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const migrationSql = await fs.readFile(
      path.resolve(__dirname, '../../../drizzle/0000_init_auth.sql'),
      'utf8',
    );
    await pool.query(migrationSql);

    const db = drizzle(pool, { schema });
    repository = new DrizzleIdentityRepository(db, passwordHasher);
    betterAuth = createBetterAuthInstance(db);
    if (providerConfig.mode === 'mock') {
      await seedMockUsersIntoRepository(repository, passwordHasher);
    }
  } else {
    const memRepo = new InMemoryIdentityRepository(passwordHasher);
    if (providerConfig.mode === 'mock') {
      await memRepo.seedMockAccounts();
    }
    repository = memRepo;
  }

  const bootstrapAdmin = new BootstrapAdminUseCase(repository, passwordHasher);
  await bootstrapAdmin.execute({
    ...(process.env.BOOTSTRAP_ADMIN_EMAIL !== undefined
      ? { email: process.env.BOOTSTRAP_ADMIN_EMAIL }
      : {}),
    ...(process.env.BOOTSTRAP_ADMIN_PASSWORD !== undefined
      ? { password: process.env.BOOTSTRAP_ADMIN_PASSWORD }
      : {}),
  });

  const app = buildIdentityServer({
    repository,
    passwordHasher,
    tokenIssuer,
    allowMockKey: providerConfig.mode === 'mock',
    ...(process.env.INTERNAL_JWT_PUBLIC_KEY !== undefined
      ? { publicKeyPem: process.env.INTERNAL_JWT_PUBLIC_KEY }
      : {}),
    ...(betterAuth !== undefined ? { betterAuth } : {}),
  });

  await app.listen({ port, host });
  logger.info({ port, host, providerConfig }, 'identity HTTP server listening');
}

start().catch((err) => {
  logger.error({ err }, 'Failed to start identity server');
  process.exit(1);
});
