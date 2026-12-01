import { createLogger, resolveProviderConfig } from '@cilqe/observability';
import { InMemoryBlankTemplateRepository } from '../../infrastructure/persistence/in-memory-blank-template.repository.js';
import { buildServer } from './server.js';

const logger = createLogger('catalog-templates');
const providerConfig = resolveProviderConfig();
const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? '0.0.0.0';

const app = buildServer({
  repository: new InMemoryBlankTemplateRepository(),
});

app
  .listen({ port, host })
  .then(() => {
    logger.info({ port, host, providerConfig }, 'catalog-templates HTTP server listening');
  })
  .catch((err) => {
    logger.error({ err }, 'Failed to start catalog-templates server');
    process.exit(1);
  });
