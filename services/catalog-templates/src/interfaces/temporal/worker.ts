import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NativeConnection, Worker } from '@temporalio/worker';
import type { ProviderId } from '@cilqe/generated-types';
import { createLogger, resolveProviderConfig } from '@cilqe/observability';
import { TASK_QUEUES } from '@cilqe/temporal-contracts';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import type { AssetMirrorPort } from '../../domain/ports/asset-mirror.port.js';
import type {
  BlankTemplateRepository,
} from '../../domain/ports/blank-template.repository.js';
import type { IngestionRunRepository } from '../../domain/ports/ingestion-run.repository.js';
import type { ProviderCatalogAdapter } from '../../domain/ports/provider-catalog.adapter.js';
import type { ProviderTemplateAdapter } from '../../domain/ports/provider-template.adapter.js';
import type {
  RawProductFamilyRepository,
  RawProductIngestionRunRepository,
} from '../../domain/ports/raw-product-family.repository.js';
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
} from './catalog-ingestion.activities.js';

const logger = createLogger('catalog-templates-worker');
const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function run(): Promise<void> {
  const providerConfig = resolveProviderConfig(process.env, 'CATALOG_PROVIDER_MODE');
  const address = process.env.TEMPORAL_ADDRESS ?? '127.0.0.1:7233';
  const namespace = process.env.TEMPORAL_NAMESPACE ?? 'default';

  let templateRepository: BlankTemplateRepository;
  let runRepository: IngestionRunRepository;
  let rawFamilyRepository: RawProductFamilyRepository;
  let rawRunRepository: RawProductIngestionRunRepository;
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
    templateRepository = new DrizzleBlankTemplateRepository(db);
    runRepository = new DrizzleIngestionRunRepository(db);
    rawFamilyRepository = new DrizzleRawProductFamilyRepository(db);
    rawRunRepository = new DrizzleRawProductIngestionRunRepository(db);
  } else {
    templateRepository = new InMemoryBlankTemplateRepository();
    runRepository = new InMemoryIngestionRunRepository();
    rawFamilyRepository = new InMemoryRawProductFamilyRepository();
    rawRunRepository = new InMemoryRawProductIngestionRunRepository();
  }

  const adapters = new Map<ProviderId, ProviderTemplateAdapter>([
    ['gelato', new GelatoTemplateAdapter({ mode: providerConfig.mode })],
  ]);
  const catalogAdapters = new Map<ProviderId, ProviderCatalogAdapter>([
    ['gelato', new GelatoCatalogAdapter({ mode: providerConfig.mode })],
  ]);

  const assetMirror: AssetMirrorPort =
    providerConfig.mode === 'mock'
      ? new MockAssetMirrorAdapter()
      : new MinioAssetMirrorAdapter();

  const connection = await NativeConnection.connect({ address });
  const worker = await Worker.create({
    connection,
    namespace,
    taskQueue: TASK_QUEUES.CATALOG_ACTIVITIES,
    activities: {
      ...createCatalogTemplateIngestionActivities({
        adapters,
        assetMirror,
        templateRepository,
        runRepository,
      }),
      ...createCatalogRawProductActivities({
        catalogAdapters,
        familyRepository: rawFamilyRepository,
        runRepository: rawRunRepository,
      }),
    },
  });

  logger.info(
    { address, namespace, taskQueue: TASK_QUEUES.CATALOG_ACTIVITIES, providerConfig },
    'catalog-templates Temporal activity worker started',
  );
  await worker.run();
}

run().catch((err) => {
  logger.error({ err }, 'catalog-templates Temporal activity worker crashed');
  process.exit(1);
});
