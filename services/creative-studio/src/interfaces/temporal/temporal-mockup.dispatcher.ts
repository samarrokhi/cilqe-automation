import { Client, Connection } from '@temporalio/client';
import { TASK_QUEUES, type MockupRenderWorkflowInput } from '@cilqe/temporal-contracts';
import type { MockupJobDispatcherPort } from '../../domain/ports/mockup-job.dispatcher.js';

export interface TemporalMockupDispatcherConfig {
  readonly address: string;
  readonly namespace?: string;
}

export class TemporalMockupDispatcher implements MockupJobDispatcherPort {
  private clientPromise: Promise<Client> | null = null;

  public constructor(private readonly config: TemporalMockupDispatcherConfig) {}

  private async getClient(): Promise<Client> {
    if (!this.clientPromise) {
      this.clientPromise = Connection.connect({ address: this.config.address }).then(
        (connection) =>
          new Client({
            connection,
            ...(this.config.namespace ? { namespace: this.config.namespace } : {}),
          }),
      );
    }
    return this.clientPromise;
  }

  public async startMockupRender(
    workflowId: string,
    input: MockupRenderWorkflowInput,
  ): Promise<void> {
    const client = await this.getClient();
    await client.workflow.start('mockupRenderWorkflow', {
      taskQueue: TASK_QUEUES.CREATIVE_RENDERING,
      workflowId,
      args: [input],
    });
  }
}
