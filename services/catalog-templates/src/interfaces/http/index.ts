import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ProviderId } from '@cilqe/generated-types';
import { createLogger, resolveProviderConfig } from '@cilqe/observability';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import type { AssetMirrorPort } from '../../domain/ports/asset-mirror.port.js';
import type { BlankTemplateRepository } from '../../domain/ports/blank-template.repository.js';
import type { IngestionRunRepository } from '../../domain/ports/ingestion-run.repository.js';
import type { ProviderCatalogAdapter } from '../../domain/ports/provider-catalog.adapter.js';
import type { ProviderTemplateAdapter } from '../../domain/ports/provider-template.adapter.js';
import type {
  RawProductFamilyRepository,
  RawProductIngestionDispatcherPort,
  RawProductIngestionRunRepository,
} from '../../domain/ports/raw-product-family.repository.js';
import type { TemplateIngestionDispatcherPort } from '../../domain/ports/template-ingestion.dispatcher.js';
import { GelatoCatalogAdapter } from '../../infrastructure/adapters/gelato/gelato-catalog.adapter.js';
import { GelatoTemplateAdapter } from '../../infrastructure/adapters/gelato/gelato-template.adapter.js';
import { MinioAssetMirrorAdapter } from '../../infrastructure/adapters/storage/minio-asset-mirror.adapter.js';
import { MockAssetMirrorAdapter } from '../../infrastructure/adapters/storage/mock-asset-mirror.adapter.js';
import {
  DrizzleBlankTemplateRepository,
  DrizzleIngestionRunRepository,
} from '../../infrastructure/persistence/drizzle-blank-template.repository.js';
import {
  DrizzleRawProductFamilyRepository,
  DrizzleRawProductIngestionRunRepository,
} from '../../infrastructure/persistence/drizzle-raw-product-family.repository.js';
import {
  InMemoryBlankTemplateRepository,
  InMemoryIngestionRunRepository,
} from '../../infrastructure/persistence/in-memory-blank-template.repository.js';
import {
  InMemoryRawProductFamilyRepository,
  InMemoryRawProductIngestionRunRepository,
} from '../../infrastructure/persistence/in-memory-raw-product-family.repository.js';
import * as schema from '../../infrastructure/persistence/schema.js';
import {
  createCatalogRawProductActivities,
  createCatalogTemplateIngestionActivities,
} from '../temporal/catalog-ingestion.activities.js';
import {
  InProcessIngestionDispatcher,
  InProcessRawProductIngestionDispatcher,
} from '../temporal/in-process-ingestion.dispatcher.js';
import {
  TemporalIngestionDispatcher,
  TemporalRawProductIngestionDispatcher,
} from '../temporal/temporal-ingestion.dispatcher.js';
import { buildServer } from './server.js';

const logger = createLogger('catalog-templates');
const catalogProviderConfig = resolveProviderConfig(process.env, 'CATALOG_PROVIDER_MODE');
const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? '0.0.0.0';
const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function start(): Promise<void> {
  let repository: BlankTemplateRepository;
  let runRepository: IngestionRunRepository;
  let rawProductFamilyRepository: RawProductFamilyRepository;
  let rawProductRunRepository: RawProductIngestionRunRepository;
  if (process.env.DATABASE_URL) {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const migrationSql = await fs.readFile(
      path.resolve(__dirname, '../../../drizzle/0000_init_catalog.sql'),
      'utf8',
    );
    await pool.query(migrationSql);
    const rawMigrationSql = await fs.readFile(
      path.resolve(__dirname, '../../../drizzle/0001_raw_product_families.sql'),
      'utf8',
    );
    await pool.query(rawMigrationSql);
    const variantSelectionSql = await fs.readFile(
      path.resolve(__dirname, '../../../drizzle/0002_raw_product_variant_selection.sql'),
      'utf8',
    );
    await pool.query(variantSelectionSql);

    const db = drizzle(pool, { schema });
    repository = new DrizzleBlankTemplateRepository(db);
    runRepository = new DrizzleIngestionRunRepository(db);
    rawProductFamilyRepository = new DrizzleRawProductFamilyRepository(db);
    rawProductRunRepository = new DrizzleRawProductIngestionRunRepository(db);
  } else {
    repository = new InMemoryBlankTemplateRepository();
    runRepository = new InMemoryIngestionRunRepository();
    rawProductFamilyRepository = new InMemoryRawProductFamilyRepository();
    rawProductRunRepository = new InMemoryRawProductIngestionRunRepository();
  }

  const catalogAdapters = new Map<ProviderId, ProviderCatalogAdapter>([
    ['gelato', new GelatoCatalogAdapter({ mode: catalogProviderConfig.mode })],
  ]);

  let dispatcher: TemplateIngestionDispatcherPort;
  let rawProductDispatcher: RawProductIngestionDispatcherPort;
  if (process.env.TEMPORAL_ADDRESS) {
    const temporalOpts = {
      address: process.env.TEMPORAL_ADDRESS,
      ...(process.env.TEMPORAL_NAMESPACE !== undefined
        ? { namespace: process.env.TEMPORAL_NAMESPACE }
        : {}),
    };
    dispatcher = new TemporalIngestionDispatcher(temporalOpts);
    rawProductDispatcher = new TemporalRawProductIngestionDispatcher(temporalOpts);
  } else {
    const adapters = new Map<ProviderId, ProviderTemplateAdapter>([
      ['gelato', new GelatoTemplateAdapter({ mode: catalogProviderConfig.mode })],
    ]);
    const assetMirror: AssetMirrorPort =
      catalogProviderConfig.mode === 'mock'
        ? new MockAssetMirrorAdapter()
        : new MinioAssetMirrorAdapter();
    const activities = createCatalogTemplateIngestionActivities({
      adapters,
      assetMirror,
      templateRepository: repository,
      runRepository,
    });
    dispatcher = new InProcessIngestionDispatcher(activities);

    const rawActivities = createCatalogRawProductActivities({
      catalogAdapters,
      familyRepository: rawProductFamilyRepository,
      runRepository: rawProductRunRepository,
    });
    rawProductDispatcher = new InProcessRawProductIngestionDispatcher(rawActivities);
  }

  const app = buildServer({
    repository,
    runRepository,
    dispatcher,
    rawProductFamilyRepository,
    rawProductRunRepository,
    rawProductDispatcher,
    catalogAdapters,
  });

  await app.listen({ port, host });
  logger.info(
    { port, host, catalogProviderConfig },
    'catalog-templates HTTP server listening',
  );
}

start().catch((err) => {
  logger.error({ err }, 'Failed to start catalog-templates server');
  process.exit(1);
});
