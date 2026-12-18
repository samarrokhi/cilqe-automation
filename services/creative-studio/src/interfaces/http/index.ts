import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLogger, resolveProviderConfig } from '@cilqe/observability';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import type { ArtworkPackageRepository } from '../../domain/ports/artwork-package.repository.js';
import type { MockupJobDispatcherPort } from '../../domain/ports/mockup-job.dispatcher.js';
import type { MockupRepository } from '../../domain/ports/mockup.repository.js';
import type { ObjectStoragePort } from '../../domain/ports/object-storage.port.js';
import type { PrintSpecDocumentRepository } from '../../domain/ports/print-spec-document.repository.js';
import type { ProductReferencePhotoRepository } from '../../domain/ports/product-reference-photo.repository.js';
import type { StudioBlankBaseRepository } from '../../domain/ports/studio-blank-base.repository.js';
import { createAiMockupGenerator } from '../../infrastructure/adapters/imaging/hybrid-ai-mockup.adapter.js';
import { SharpMockupCompositorAdapter } from '../../infrastructure/adapters/imaging/sharp-mockup-compositor.adapter.js';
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
import { createCreativeStudioActivities } from '../temporal/creative-render.activities.js';
import { InProcessMockupDispatcher } from '../temporal/in-process-mockup.dispatcher.js';
import { TemporalMockupDispatcher } from '../temporal/temporal-mockup.dispatcher.js';
import { buildServer } from './server.js';

const logger = createLogger('creative-studio');
const creativeProviderConfig = resolveProviderConfig(process.env, 'CREATIVE_PROVIDER_MODE');
const port = Number(process.env.PORT ?? 3004);
const host = process.env.HOST ?? '0.0.0.0';
const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function start(): Promise<void> {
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

  const compositor = new SharpMockupCompositorAdapter(objectStorage);
  const aiGenerator = createAiMockupGenerator({ mode: creativeProviderConfig.mode });

  const dispatcher: MockupJobDispatcherPort = process.env.TEMPORAL_ADDRESS
    ? new TemporalMockupDispatcher({
        address: process.env.TEMPORAL_ADDRESS,
        ...(process.env.TEMPORAL_NAMESPACE
          ? { namespace: process.env.TEMPORAL_NAMESPACE }
          : {}),
      })
    : new InProcessMockupDispatcher(
        createCreativeStudioActivities({
          artworkRepository,
          mockupRepository,
          studioBlankBaseRepository,
          referencePhotoRepository,
          printSpecRepository,
          objectStorage,
          compositor,
          aiGenerator,
        }),
      );

  const app = buildServer({
    artworkRepository,
    mockupRepository,
    studioBlankBaseRepository,
    printSpecRepository,
    referencePhotoRepository,
    objectStorage,
    compositor,
    aiGenerator,
    dispatcher,
  });

  await app.listen({ port, host });
  logger.info(
    { port, host, providerConfig: creativeProviderConfig },
    'creative-studio HTTP server listening',
  );
}

start().catch((err) => {
  logger.error({ err }, 'Failed to start creative-studio server');
  process.exit(1);
});
