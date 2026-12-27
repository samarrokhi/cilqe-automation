import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLogger } from '@cilqe/observability';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import type { CommerceRepository } from '../../domain/ports/commerce.ports.js';
import { ShopifyAdminGraphqlAdapter } from '../../infrastructure/adapters/shopify/shopify-admin-graphql.adapter.js';
import { DrizzleCommerceRepository } from '../../infrastructure/persistence/drizzle-commerce.repository.js';
import { InMemoryCommerceRepository } from '../../infrastructure/persistence/in-memory-commerce.repository.js';
import * as schema from '../../infrastructure/persistence/schema.js';
import { buildServer, resolveCommerceRuntimeConfig } from './server.js';

const logger = createLogger('commerce');
const port = Number(process.env.PORT ?? 3006);
const host = process.env.HOST ?? '0.0.0.0';
const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function start(): Promise<void> {
  const config = resolveCommerceRuntimeConfig();
  let repository: CommerceRepository;

  if (process.env.DATABASE_URL) {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const migrationSql = await fs.readFile(
      path.resolve(__dirname, '../../../drizzle/0000_commerce_init.sql'),
      'utf8',
    );
    await pool.query(migrationSql);
    const db = drizzle(pool, { schema });
    repository = new DrizzleCommerceRepository(db);
  } else {
    repository = new InMemoryCommerceRepository();
  }

  const publisher = new ShopifyAdminGraphqlAdapter();
  const app = buildServer({ repository, publisher, config });

  await app.listen({ port, host });
  logger.info({ port, host, config }, 'commerce HTTP server listening');
}

start().catch((err) => {
  logger.error({ err }, 'Failed to start commerce server');
  process.exit(1);
});
