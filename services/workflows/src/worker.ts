import { createRequire } from 'node:module';
import { NativeConnection, Worker } from '@temporalio/worker';
import { createLogger, resolveProviderConfig } from '@cilqe/observability';
import { TASK_QUEUES } from '@cilqe/temporal-contracts';
import { createCatalogActivities } from './activities/catalog.activities.js';

const require = createRequire(import.meta.url);
const logger = createLogger('workflows');

async function run(): Promise<void> {
  const providerConfig = resolveProviderConfig();
  const address = process.env.TEMPORAL_ADDRESS ?? '127.0.0.1:7233';
  const namespace = process.env.TEMPORAL_NAMESPACE ?? 'default';

  const connection = await NativeConnection.connect({ address });
  const workflowsPath = require.resolve('./workflows/catalog-readiness.workflow.js');

  const worker = await Worker.create({
    connection,
    namespace,
    taskQueue: TASK_QUEUES.CATALOG_READINESS,
    workflowsPath,
    activities: createCatalogActivities({
      verifyPrintSpecs: async () => ({ ready: true }),
      notifyReviewer: async ({ templateId, requestedBy }) => {
        logger.info({ templateId, requestedBy, providerConfig }, 'HITL notification dispatched');
      },
    }),
  });

  logger.info({ address, namespace, taskQueue: TASK_QUEUES.CATALOG_READINESS }, 'Temporal worker started');
  await worker.run();
}

run().catch((err) => {
  logger.error({ err }, 'Temporal worker crashed');
  process.exit(1);
});
