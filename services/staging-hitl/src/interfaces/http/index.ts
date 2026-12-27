import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLogger, resolveProviderConfig } from '@cilqe/observability';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import type { StagingHitlRepository } from '../../domain/ports/staging-hitl.repository.js';
import { DrizzleStagingHitlRepository } from '../../infrastructure/persistence/drizzle-staging-hitl.repository.js';
import { InMemoryStagingHitlRepository } from '../../infrastructure/persistence/in-memory-staging-hitl.repository.js';
import * as schema from '../../infrastructure/persistence/schema.js';
import { buildServer } from './server.js';

const logger = createLogger('staging-hitl');
const providerConfig = resolveProviderConfig();
const port = Number(process.env.PORT ?? 3005);
const host = process.env.HOST ?? '0.0.0.0';
const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function start(): Promise<void> {
  let repository: StagingHitlRepository;

  if (process.env.DATABASE_URL) {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const migrationSql = await fs.readFile(
      path.resolve(__dirname, '../../../drizzle/0000_staging_hitl_init.sql'),
      'utf8',
    );
    await pool.query(migrationSql);
    const db = drizzle(pool, { schema });
    repository = new DrizzleStagingHitlRepository(db);
  } else {
    repository = new InMemoryStagingHitlRepository();
  }

  const app = buildServer({ repository });
  await app.listen({ port, host });
  logger.info({ port, host, providerConfig }, 'staging-hitl HTTP server listening');
}

start().catch((err) => {
  logger.error({ err }, 'Failed to start staging-hitl server');
  process.exit(1);
});
