import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLogger, resolveProviderConfig } from '@cilqe/observability';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import type { ProductBundleRepository } from '../../domain/ports/product-bundle.repository.js';
import type { ProductOfferRepository } from '../../domain/ports/product-offer.repository.js';
import type { ProductTemplateRepository } from '../../domain/ports/product-template.repository.js';
import type { SampleVerificationRepository } from '../../domain/ports/sample-verification.repository.js';
import {
  DrizzleProductBundleRepository,
  DrizzleProductOfferRepository,
  DrizzleProductTemplateRepository,
  DrizzleSampleVerificationRepository,
} from '../../infrastructure/persistence/drizzle-merchandising.repositories.js';
import {
  InMemoryProductBundleRepository,
  InMemoryProductOfferRepository,
  InMemoryProductTemplateRepository,
  InMemorySampleVerificationRepository,
} from '../../infrastructure/persistence/in-memory-merchandising.repositories.js';
import * as schema from '../../infrastructure/persistence/schema.js';
import { buildServer } from './server.js';

const logger = createLogger('merchandising');
const providerConfig = resolveProviderConfig();
const port = Number(process.env.PORT ?? 3003);
const host = process.env.HOST ?? '0.0.0.0';
const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function start(): Promise<void> {
  let offerRepository: ProductOfferRepository;
  let bundleRepository: ProductBundleRepository;
  let templateRepository: ProductTemplateRepository;
  let sampleVerificationRepository: SampleVerificationRepository;

  if (process.env.DATABASE_URL) {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const migrationSql = await fs.readFile(
      path.resolve(__dirname, '../../../drizzle/0000_merchandising_offers_bundles.sql'),
      'utf8',
    );
    await pool.query(migrationSql);
    const stage2MigrationSql = await fs.readFile(
      path.resolve(__dirname, '../../../drizzle/0001_offer_bundle_pricing_and_creative.sql'),
      'utf8',
    );
    await pool.query(stage2MigrationSql);
    const templatesMigrationSql = await fs.readFile(
      path.resolve(__dirname, '../../../drizzle/0002_cilqe_product_templates.sql'),
      'utf8',
    );
    await pool.query(templatesMigrationSql);
    const sampleVerificationsMigrationSql = await fs.readFile(
      path.resolve(__dirname, '../../../drizzle/0003_template_sample_verifications.sql'),
      'utf8',
    );
    await pool.query(sampleVerificationsMigrationSql);

    const db = drizzle(pool, { schema });
    offerRepository = new DrizzleProductOfferRepository(db);
    bundleRepository = new DrizzleProductBundleRepository(db);
    templateRepository = new DrizzleProductTemplateRepository(db);
    sampleVerificationRepository = new DrizzleSampleVerificationRepository(db);
  } else {
    offerRepository = new InMemoryProductOfferRepository();
    bundleRepository = new InMemoryProductBundleRepository();
    templateRepository = new InMemoryProductTemplateRepository();
    sampleVerificationRepository = new InMemorySampleVerificationRepository();
  }

  const app = buildServer({
    offerRepository,
    bundleRepository,
    templateRepository,
    sampleVerificationRepository,
  });

  await app.listen({ port, host });
  logger.info({ port, host, providerConfig }, 'merchandising HTTP server listening');
}

start().catch((err) => {
  logger.error({ err }, 'Failed to start merchandising server');
  process.exit(1);
});
