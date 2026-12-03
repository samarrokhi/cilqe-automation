import type { ProviderId } from '@cilqe/generated-types';
import { createLogger, resolveProviderConfig } from '@cilqe/observability';
import type { ProviderCatalogAdapter } from '../../domain/ports/provider-catalog.adapter.js';
import { GelatoCatalogAdapter } from '../../infrastructure/adapters/gelato/gelato-catalog.adapter.js';
import { buildServer } from './server.js';

const logger = createLogger('catalog-templates');
const catalogProviderConfig = resolveProviderConfig(process.env, 'CATALOG_PROVIDER_MODE');
const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? '0.0.0.0';

async function start(): Promise<void> {
  const catalogAdapters = new Map<ProviderId, ProviderCatalogAdapter>([
    ['gelato', new GelatoCatalogAdapter({ mode: catalogProviderConfig.mode })],
  ]);

  const app = buildServer({ catalogAdapters });

  await app.listen({ port, host });
  logger.info(
    { port, host, catalogProviderConfig },
    'catalog-templates live supplier catalog server listening',
  );
}

start().catch((err) => {
  logger.error({ err }, 'Failed to start catalog-templates server');
  process.exit(1);
});
