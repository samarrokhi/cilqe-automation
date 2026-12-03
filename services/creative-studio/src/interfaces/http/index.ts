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
import { GeminiMockupAdapter } from '../../infrastructure/adapters/gemini/gemini-mockup.adapter.js';
import { SharpMockupCompositorAdapter } from '../../infrastructure/adapters/imaging/sharp-mockup-compositor.adapter.js';
import { InMemoryObjectStorageAdapter } from '../../infrastructure/adapters/storage/in-memory-object-storage.adapter.js';
import { MinioObjectStorageAdapter } from '../../infrastructure/adapters/storage/minio-object-storage.adapter.js';
import {
  DrizzleArtworkPackageRepository,
  DrizzleMockupRepository,
} from '../../infrastructure/persistence/drizzle-creative.repositories.js';
import {
  InMemoryArtworkPackageRepository,
  InMemoryMockupRepository,
} from '../../infrastructure/persistence/in-memory-creative.repositories.js';
import * as schema from '../../infrastructure/persistence/schema.js';
import { createCreativeStudioActivities } from '../temporal/creative-render.activities.js';
import { InProcessMockupDispatcher } from '../temporal/in-process-mockup.dispatcher.js';
import { TemporalMockupDispatcher } from '../temporal/temporal-mockup.dispatcher.js';
import { buildServer } from './server.js';

const logger = createLogger('creative-studio');
const providerConfig = resolveProviderConfig();
const port = Number(process.env.PORT ?? 3004);
const host = process.env.HOST ?? '0.0.0.0';
const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function start(): Promise<void> {
  let artworkRepository: ArtworkPackageRepository;
  let mockupRepository: MockupRepository;

  if (process.env.DATABASE_URL) {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const migrationSql = await fs.readFile(
      path.resolve(__dirname, '../../../drizzle/0000_creative_studio_init.sql'),
      'utf8',
    );
    await pool.query(migrationSql);
    const db = drizzle(pool, { schema });
    artworkRepository = new DrizzleArtworkPackageRepository(db);
    mockupRepository = new DrizzleMockupRepository(db);
  } else {
    artworkRepository = new InMemoryArtworkPackageRepository();
    mockupRepository = new InMemoryMockupRepository();
  }

  const objectStorage: ObjectStoragePort = process.env.S3_ENDPOINT
    ? new MinioObjectStorageAdapter()
    : new InMemoryObjectStorageAdapter();

  const compositor = new SharpMockupCompositorAdapter();
  const aiGenerator = new GeminiMockupAdapter({ mode: providerConfig.mode });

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
          objectStorage,
          compositor,
          aiGenerator,
        }),
      );

  const app = buildServer({
    artworkRepository,
    mockupRepository,
    objectStorage,
    compositor,
    aiGenerator,
    dispatcher,
  });

  await app.listen({ port, host });
  logger.info({ port, host, providerConfig }, 'creative-studio HTTP server listening');
}

start().catch((err) => {
  logger.error({ err }, 'Failed to start creative-studio server');
  process.exit(1);
});
