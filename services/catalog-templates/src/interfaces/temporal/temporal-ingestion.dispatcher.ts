import { Client, Connection } from '@temporalio/client';
import {
  TASK_QUEUES,
  type TemplateIngestionWorkflowInput,
} from '@cilqe/temporal-contracts';
import type {
  DispatchTemplateIngestionInput,
  TemplateIngestionDispatcherPort,
} from '../../domain/ports/template-ingestion.dispatcher.js';

export interface TemporalDispatcherOptions {
  readonly address: string;
  readonly namespace?: string;
}

export class TemporalIngestionDispatcher implements TemplateIngestionDispatcherPort {
  private clientPromise: Promise<Client> | null = null;

  public constructor(private readonly options: TemporalDispatcherOptions) {}

  public async dispatch(input: DispatchTemplateIngestionInput): Promise<void> {
    const client = await this.getClient();
    const workflowInput: TemplateIngestionWorkflowInput = {
      runId: input.runId,
      provider: input.provider,
      templateIds: input.templateIds,
      country: input.country,
      currency: input.currency,
      overwritePlacementOverrides: input.overwritePlacementOverrides,
      requestedBy: input.requestedBy,
    };

    await client.workflow.start('templateIngestionWorkflow', {
      taskQueue: TASK_QUEUES.TEMPLATE_INGESTION,
      workflowId: input.workflowId,
      args: [workflowInput],
    });
  }

  private getClient(): Promise<Client> {
    if (!this.clientPromise) {
      this.clientPromise = Connection.connect({ address: this.options.address }).then(
        (connection) =>
          new Client({
            connection,
            namespace: this.options.namespace ?? 'default',
          }),
      );
    }
    return this.clientPromise;
  }
}
