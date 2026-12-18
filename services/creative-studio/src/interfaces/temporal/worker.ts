import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLogger, resolveProviderConfig } from '@cilqe/observability';
import { TASK_QUEUES } from '@cilqe/temporal-contracts';
import { NativeConnection, Worker } from '@temporalio/worker';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import type { ArtworkPackageRepository } from '../../domain/ports/artwork-package.repository.js';
import type { MockupRepository } from '../../domain/ports/mockup.repository.js';
import type { ObjectStoragePort } from '../../domain/ports/object-storage.port.js';
import type { PrintSpecDocumentRepository } from '../../domain/ports/print-spec-document.repository.js';
import type { ProductReferencePhotoRepository } from '../../domain/ports/product-reference-photo.repository.js';
import type { StudioBlankBaseRepository } from '../../domain/ports/studio-blank-base.repository.js';
import { createAiMockupGenerator } from '../../infrastructure/adapters/imaging/hybrid-ai-mockup.adapter.js';
import { SharpMockupCompositorAdapter } from '../../infrastructure/adapters/imaging/sharp-mockup-compositor.adapter.js';
import { SharpSyntheticGuideAdapter } from '../../infrastructure/adapters/imaging/sharp-synthetic-guide.adapter.js';
import { InMemoryObjectStorageAdapter } from '../../infrastructure/adapters/storage/in-memory-object-storage.adapter.js';
import { MinioObjectStorageAdapter } from '../../infrastructure/adapters/storage/minio-object-storage.adapter.js';
import {
  DrizzleArtworkPackageRepository,
  DrizzleMockupRepository,
  DrizzlePrintSpecDocumentRepository,
  DrizzleProductReferencePhotoRepository,
  DrizzleStudioBlankBaseRepository,
} from '../../infrastructure/persistence/drizzle-creative.repositories.js';
import {
  InMemoryArtworkPackageRepository,
  InMemoryMockupRepository,
  InMemoryPrintSpecDocumentRepository,
  InMemoryProductReferencePhotoRepository,
  InMemoryStudioBlankBaseRepository,
} from '../../infrastructure/persistence/in-memory-creative.repositories.js';
import * as schema from '../../infrastructure/persistence/schema.js';
import { createCreativeStudioActivities } from './creative-render.activities.js';

const logger = createLogger('creative-studio-worker');
const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function run(): Promise<void> {
  const providerConfig = resolveProviderConfig(process.env, 'CREATIVE_PROVIDER_MODE');
  let artworkRepository: ArtworkPackageRepository;
  let mockupRepository: MockupRepository;
  let studioBlankBaseRepository: StudioBlankBaseRepository;
  let printSpecRepository: PrintSpecDocumentRepository;
  let referencePhotoRepository: ProductReferencePhotoRepository;

  if (process.env.DATABASE_URL) {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const migration0Sql = await fs.readFile(
      path.resolve(__dirname, '../../../drizzle/0000_creative_studio_init.sql'),
      'utf8',
    );
    const migration1Sql = await fs.readFile(
      path.resolve(__dirname, '../../../drizzle/0001_studio_blank_bases.sql'),
      'utf8',
    );
    const migration2Sql = await fs.readFile(
      path.resolve(__dirname, '../../../drizzle/0002_print_spec_documents.sql'),
      'utf8',
    );
    const migration3Sql = await fs.readFile(
      path.resolve(__dirname, '../../../drizzle/0003_product_reference_photos.sql'),
      'utf8',
    );
    const migration4Sql = await fs.readFile(
      path.resolve(__dirname, '../../../drizzle/0004_reference_photo_pattern_roles.sql'),
      'utf8',
    );
    const migration5Sql = await fs.readFile(
      path.resolve(__dirname, '../../../drizzle/0005_print_spec_blank_matching.sql'),
      'utf8',
    );
    await pool.query(migration0Sql);
    await pool.query(migration1Sql);
    await pool.query(migration2Sql);
    await pool.query(migration3Sql);
    await pool.query(migration4Sql);
    await pool.query(migration5Sql);
    const db = drizzle(pool, { schema });
    artworkRepository = new DrizzleArtworkPackageRepository(db);
    mockupRepository = new DrizzleMockupRepository(db);
    studioBlankBaseRepository = new DrizzleStudioBlankBaseRepository(db);
    printSpecRepository = new DrizzlePrintSpecDocumentRepository(db);
    referencePhotoRepository = new DrizzleProductReferencePhotoRepository(db);
  } else {
    artworkRepository = new InMemoryArtworkPackageRepository();
    mockupRepository = new InMemoryMockupRepository();
    studioBlankBaseRepository = new InMemoryStudioBlankBaseRepository();
    printSpecRepository = new InMemoryPrintSpecDocumentRepository();
    referencePhotoRepository = new InMemoryProductReferencePhotoRepository();
  }

  const objectStorage: ObjectStoragePort = process.env.S3_ENDPOINT
    ? new MinioObjectStorageAdapter()
    : new InMemoryObjectStorageAdapter();

  const activities = createCreativeStudioActivities({
    artworkRepository,
    mockupRepository,
    studioBlankBaseRepository,
    referencePhotoRepository,
    printSpecRepository,
    objectStorage,
    compositor: new SharpMockupCompositorAdapter(objectStorage),
    aiGenerator: createAiMockupGenerator({ mode: providerConfig.mode }),
    syntheticGuideRenderer: new SharpSyntheticGuideAdapter(),
  });

  const address = process.env.TEMPORAL_ADDRESS ?? '127.0.0.1:7233';
  const connection = await NativeConnection.connect({ address });
  const worker = await Worker.create({
    connection,
    namespace: process.env.TEMPORAL_NAMESPACE ?? 'default',
    taskQueue: TASK_QUEUES.CREATIVE_ACTIVITIES,
    activities,
  });

  logger.info(
    { address, taskQueue: TASK_QUEUES.CREATIVE_ACTIVITIES, providerConfig },
    'creative-studio Temporal activity worker started',
  );
  await worker.run();
}

run().catch((err) => {
  logger.error({ err }, 'creative-studio worker failed');
  process.exit(1);
});
