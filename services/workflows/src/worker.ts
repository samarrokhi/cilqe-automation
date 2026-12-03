import { createRequire } from 'node:module';
import { NativeConnection, Worker } from '@temporalio/worker';
import { createLogger } from '@cilqe/observability';
import { TASK_QUEUES } from '@cilqe/temporal-contracts';

const require = createRequire(import.meta.url);
const logger = createLogger('workflows');

async function run(): Promise<void> {
  const address = process.env.TEMPORAL_ADDRESS ?? '127.0.0.1:7233';
  const namespace = process.env.TEMPORAL_NAMESPACE ?? 'default';

  const connection = await NativeConnection.connect({ address });
  const workflowsPath = require.resolve('./workflows/index.js');

  // Split task queue: workflows run on CREATIVE_RENDERING and proxy activities to CREATIVE_ACTIVITIES
  const creativeRenderWorker = await Worker.create({
    connection,
    namespace,
    taskQueue: TASK_QUEUES.CREATIVE_RENDERING,
    workflowsPath,
  });

  logger.info(
    {
      address,
      namespace,
      taskQueues: [TASK_QUEUES.CREATIVE_RENDERING],
    },
    'Temporal workflow worker started',
  );

  await creativeRenderWorker.run();
}

run().catch((err) => {
  logger.error({ err }, 'Temporal worker crashed');
  process.exit(1);
});
